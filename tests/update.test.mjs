import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync } from 'node:crypto';
import fsPromises, { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyUpdateSignature as verifyReleaseSignature } from '../lib/update.js';

const home = await mkdtemp(join(tmpdir(), 'dsh-memory-update-'));
try {
  // Exercise the real packer and updater with a separate trust root in the
  // fixture. The shipped module keeps its pinned release key.
  const fixture = join(home, 'package');
  await mkdir(fixture);
  await mkdir(join(fixture, 'scripts'));
  for (const path of ['lib', 'package.json', 'cordis.patch.yml', 'scripts/pack-update.mjs']) {
    await cp(new URL('../' + path, import.meta.url), join(fixture, path), { recursive: true });
  }

  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const signingKeyPath = join(home, 'test-private.pem');
  await writeFile(signingKeyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  const fixtureUpdater = join(fixture, 'lib', 'update.js');
  const updaterSource = await readFile(fixtureUpdater, 'utf8');
  const testUpdaterSource = updaterSource.replace(
    /-----BEGIN PUBLIC KEY-----[\s\S]*?-----END PUBLIC KEY-----/,
    publicKey.export({ type: 'spki', format: 'pem' }).trim(),
  );
  assert.notEqual(testUpdaterSource, updaterSource, 'fixture public key must replace the pinned key');
  await writeFile(fixtureUpdater, testUpdaterSource);
  const { createUpdater, validateUpdate, verifyUpdateSignature } = await import(pathToFileURL(fixtureUpdater));
  const root = join(home, 'profiles', 'desktop', 'node_modules', 'dsh-memory');
  const storage = join(home, 'storages', 'dsh-memory');
  await mkdir(root, { recursive: true });
  await mkdir(storage, { recursive: true });
  const oldManifest = JSON.stringify({ name: 'dsh-memory', version: '0.17.0' });
  const manifest = join(root, 'package.json');
  const memory = join(storage, 'memories.json');
  await writeFile(manifest, oldManifest);
  await writeFile(memory, 'local memory');
  const bundlePath = join(home, 'dsh-memory-update.json');
  execFileSync(process.execPath, [join(fixture, 'scripts', 'pack-update.mjs'), bundlePath], {
    env: { ...process.env, DSH_MEMORY_SIGNING_KEY: signingKeyPath },
  });
  const bytes = await readFile(bundlePath);
  const bundle = JSON.parse(bytes);
  const { version } = JSON.parse(bundle.files['package.json']);
  const url = `https://github.com/Octidote/dsh-memory/releases/download/v${version}/dsh-memory-update.json`;
  const digest = createHash('sha256').update(bytes).digest('hex');
  const release = {
    tag_name: 'v' + version,
    assets: [{
      name: 'dsh-memory-update.json', state: 'uploaded', browser_download_url: url,
      size: bytes.length, digest: 'sha256:' + digest,
    }],
  };

  // A bundle whose digest matches but whose contents were swapped must still be
  // rejected: the GitHub digest proves the transfer, not the release.
  assert.equal(verifyUpdateSignature(bundle), true);
  assert.equal(verifyReleaseSignature(bundle), false, 'test key must never be trusted by the shipped verifier');
  assert.equal(verifyUpdateSignature({ ...bundle, files: { ...bundle.files, 'lib/index.js': 'malicious' } }), false);
  assert.equal(verifyUpdateSignature({ format: 1, files: bundle.files }), false);
  assert.throws(() => validateUpdate({ ...bundle, files: { ...bundle.files, 'lib/index.js': 'malicious' } }, version), /签名校验失败/);

  let downloads = 0;
  let checks = 0;
  let damaged = true;
  const request = async (address) => {
    if (address === url) {
      downloads += 1;
      const download = Buffer.from(bytes);
      if (damaged) download[0] ^= 1;
      return new Response(download);
    }
    assert.equal(address, 'https://api.github.com/repos/Octidote/dsh-memory/releases/latest');
    checks += 1;
    return Response.json(release);
  };
  const updater = createUpdater({ root, request });
  assert.deepEqual(await updater.status(), { currentVersion: '0.17.0', availableVersion: version, pendingVersion: null });
  assert.equal(downloads, 0);
  await assert.rejects(updater.install('99.0.0'), /可用版本已变化/);
  await assert.rejects(updater.install(version), /校验失败/);
  assert.equal(await readFile(manifest, 'utf8'), oldManifest);
  assert.throws(() => validateUpdate({ ...bundle, files: { ...bundle.files, 'lib/../../outside.js': '' } }, version), /文件清单无效/);
  assert.throws(() => validateUpdate(bundle, '99.0.0'), /发布版本不匹配/);

  damaged = false;
  const results = await Promise.all([updater.install(version), updater.install(version)]);
  assert.deepEqual(results, [{ pendingVersion: version }, { pendingVersion: version }]);
  assert.equal(downloads, 2);
  assert.equal(checks, 1);
  assert.deepEqual(await updater.status(), { currentVersion: '0.17.0', availableVersion: null, pendingVersion: version });
  for (const [path, contents] of Object.entries(bundle.files)) {
    assert.equal(await readFile(join(root, path), 'utf8'), contents);
  }
  assert.equal(await readFile(memory, 'utf8'), 'local memory');
  // The previous version is retained so a bad build can be rolled back.
  const previous = join(root, '..', '.dsh-memory-update', 'previous');
  assert.equal(await readFile(join(previous, 'package.json'), 'utf8'), oldManifest);
  const restarted = createUpdater({ root, request });
  assert.deepEqual(await restarted.status(), { currentVersion: version, availableVersion: null, pendingVersion: null });
  const noRelease = createUpdater({ root, request: async () => new Response(null, { status: 404 }) });
  assert.equal((await noRelease.status()).availableVersion, null);

  // A rejected lookup must not poison the cache for the whole check interval.
  let failing = true;
  const flaky = createUpdater({
    root,
    request: async () => {
      if (failing) throw new Error('network down');
      return Response.json(release);
    },
  });
  const failed = await flaky.status();
  assert.equal(failed.availableVersion, null);
  assert.match(failed.error ?? '', /network down/);
  failing = false;
  assert.equal((await flaky.status()).availableVersion, null);

  // Simulate a second upgrade after a restart. Keep an unrelated manual
  // backup beside previous, as users may have saved one during recovery.
  const work = join(root, '..', '.dsh-memory-update');
  const saved = join(work, 'manual-backup');
  await writeFile(saved, 'keep me');
  const intermediate = JSON.stringify({ ...JSON.parse(bundle.files['package.json']), version: '0.18.0' });
  await writeFile(manifest, intermediate);
  const second = createUpdater({ root, request });
  // Simulate Windows refusing either rename during a second update.
  // Restore the builtin immediately so the retry uses real filesystem calls.
  const rename = fsPromises.rename;
  for (const destination of [previous, root]) {
    let failed = false;
    fsPromises.rename = async (from, to) => {
      if (to === destination && !failed) {
        failed = true;
        throw Object.assign(new Error('simulated file lock'), { code: 'EPERM' });
      }
      return rename(from, to);
    };
    syncBuiltinESMExports();
    try {
      await assert.rejects(second.install(version), /simulated file lock/);
    } finally {
      fsPromises.rename = rename;
      syncBuiltinESMExports();
    }
    assert.equal(await readFile(manifest, 'utf8'), intermediate);
    assert.equal(await readFile(join(previous, 'package.json'), 'utf8'), oldManifest);
    assert.equal(await readFile(saved, 'utf8'), 'keep me');
    assert.deepEqual((await readdir(work)).sort(), ['manual-backup', 'previous']);
  }
  assert.deepEqual(await second.install(version), { pendingVersion: version });
  assert.equal(await readFile(manifest, 'utf8'), bundle.files['package.json']);
  assert.equal(await readFile(join(previous, 'package.json'), 'utf8'), intermediate);
  assert.equal(await readFile(join(previous, 'lib/index.js'), 'utf8'), bundle.files['lib/index.js']);
  assert.equal(await readFile(saved, 'utf8'), 'keep me');
  assert.equal(await readFile(memory, 'utf8'), 'local memory');
  assert.deepEqual((await readdir(work)).sort(), ['manual-backup', 'previous']);
} finally {
  await rm(home, { recursive: true, force: true });
}
console.log(JSON.stringify({ ok: true, update: true, invalidAssetRejected: true, localMemoryPreserved: true, signatureVerified: true, rollbackKept: true, repeatedUpdate: true }));
