import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform !== 'win32' || !process.argv[2]) {
  throw new Error('Usage on Windows: node tests/windows-installer.test.mjs <setup.exe>');
}
const root = fileURLToPath(new URL('../', import.meta.url));
const exe = resolve(process.argv[2]);
const home = await mkdtemp(join(tmpdir(), 'DSH 中文 目录-'));
const profile = join(home, 'profiles', 'desktop');
const manifest = join(profile, 'package.json');
const target = join(profile, 'node_modules', 'dsh-memory');
const history = join(profile, '.dsh-memory-backups');
const storage = join(home, 'storages', 'dsh-memory');
const empty = join(home, 'empty');
const json = file => readFile(file, 'utf8').then(JSON.parse);
const files = ['package.json', 'cordis.patch.yml', ...(await readdir(join(root, 'lib'))).map(f => 'lib/' + f)];
const original = {
  name: 'dsh-profile-desktop', private: true, dependencies: { 'other-plugin': '1.2.3' },
  dsh: { profile: { bundles: ['other-plugin'], title: '默认配置' } },
};
const registered = structuredClone(original);
registered.dsh.profile.bundles.push('dsh-memory');

function run(expected, ...args) {
  const result = spawnSync(exe, ['/quiet', ...args], {
    cwd: empty, windowsHide: true, timeout: 15000,
    env: { SystemRoot: process.env.SystemRoot, WINDIR: process.env.SystemRoot,
      TEMP: home, TMP: home, PATH: empty, DSH_HOME: home },
  });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, 'installer exit status');
}

async function checkInstall() {
  assert.deepEqual(await json(manifest), registered);
  for (const file of files) {
    assert.deepEqual(await readFile(join(target, file)), await readFile(join(root, file)), file);
  }
}

try {
  await mkdir(empty);
  await mkdir(storage, { recursive: true });
  await writeFile(join(storage, 'key.bin'), Buffer.alloc(32, 87));
  await writeFile(join(storage, 'memories.json'), 'unchanged');
  run(1); // Uninitialized profile.
  await mkdir(profile, { recursive: true });
  for (const input of ['{', '{}', '{"dsh":{"profile":{"bundles":"invalid"}}}']) {
    await writeFile(manifest, input);
    run(1);
    assert.equal(await readFile(manifest, 'utf8'), input);
    await assert.rejects(stat(target), { code: 'ENOENT' });
  }
  await writeFile(manifest, JSON.stringify(original));
  run(0);
  await checkInstall();
  const [first] = await readdir(history);
  assert.deepEqual(await json(join(history, first, 'package.json')), original);
  run(0);
  await checkInstall();
  assert.deepEqual(await readdir(history), [first], 'no extra backups on repeat');
  await rm(join(target, 'lib/graph3d.html'));
  run(0);
  await checkInstall();

  const pkg = join(target, 'package.json');
  for (const invalid of [{ name: 'unrelated', version: '1.0.0' }, { name: 'dsh-memory', version: '99.0.0' }]) {
    await writeFile(pkg, JSON.stringify(invalid));
    run(1);
    assert.deepEqual(await json(pkg), invalid);
  }
  await writeFile(pkg, JSON.stringify({ name: 'dsh-memory', version: '0.23.0' }));
  await writeFile(join(target, 'lib/index.js'), 'previous version');
  const before = await readdir(history);
  run(0);
  await checkInstall();
  const [upgrade] = (await readdir(history)).filter(d => !before.includes(d));
  assert.equal(await readFile(join(history, upgrade, 'dsh-memory/lib/index.js'), 'utf8'), 'previous version');
  run(0, '/uninstall');
  assert.deepEqual(await json(manifest), original);
  await assert.rejects(stat(target), { code: 'ENOENT' });
  run(0, '/uninstall');
  assert.equal(await readFile(join(storage, 'memories.json'), 'utf8'), 'unchanged');
  assert.deepEqual(await readFile(join(storage, 'key.bin')), Buffer.alloc(32, 87));
  assert.ok(!(await readdir(profile)).some(name => /^\.dsh-memory-(stage|profile)-/.test(name)));
  console.log('Windows setup passed: empty PATH, Unicode, missing/invalid profile, install, repeat, upgrade, backup, downgrade refusal, uninstall, storage');
} finally {
  await rm(home, { recursive: true, force: true });
}
