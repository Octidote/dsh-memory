import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, symlink, unlink, writeFile } from 'node:fs/promises';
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
const local = join(profile, '.dsh-memory-local', 'node_modules', 'dsh-memory');
const history = join(profile, '.dsh-memory-backups');
const lockfile = join(profile, 'pnpm-lock.yaml');
const originalLock = [
  "lockfileVersion: '9.0'", '', 'importers:', '', '  .:', '    dependencies:',
  '      other-plugin:', '        specifier: 1.2.3', '        version: 1.2.3',
  '', 'packages:', '', '  other-plugin@1.2.3: {}', '',
].join('\r\n');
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
registered.dependencies['dsh-memory'] = 'link:./.dsh-memory-local/node_modules/dsh-memory';

function run(expected, ...args) {
  const result = spawnSync(exe, ['/quiet', ...args], {
    cwd: empty, windowsHide: true, timeout: 15000,
    env: { SystemRoot: process.env.SystemRoot, WINDIR: process.env.SystemRoot,
      TEMP: home, TMP: home, PATH: empty, DSH_HOME: home },
  });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, 'installer exit status');
}

async function checkInstall(expected = registered) {
  assert.deepEqual(await json(manifest), expected);
  assert.ok((await lstat(target)).isSymbolicLink());
  assert.equal(await realpath(target), await realpath(local));
  assert.ok(!(await lstat(local)).isSymbolicLink());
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
  await assert.rejects(lstat(target), { code: 'ENOENT' });
  await assert.rejects(stat(local), { code: 'ENOENT' });
  run(0, '/uninstall');

  // An existing dependency from another source or a foreign junction must
  // never be followed, replaced, or removed by the installer.
  const foreign = structuredClone(registered);
  foreign.dependencies['dsh-memory'] = 'link:../some-other-folder';
  await writeFile(manifest, JSON.stringify(foreign));
  run(1);
  run(1, '/uninstall');
  assert.deepEqual(await json(manifest), foreign);
  await writeFile(manifest, JSON.stringify(original));
  await symlink(storage, target, 'junction');
  run(1);
  run(1, '/uninstall');
  assert.equal(await realpath(target), await realpath(storage));
  await unlink(target);

  // Migrate an old unmanaged folder. Force the final manifest replacement
  // to fail once, after the link and package have already been staged.
  const legacy = structuredClone(original);
  legacy.dsh.profile.bundles.push('dsh-memory');
  await writeFile(manifest, JSON.stringify(legacy));
  await writeFile(lockfile, originalLock);
  await mkdir(target);
  await writeFile(pkg, JSON.stringify({ name: 'dsh-memory', version: '1.0.0' }));
  await chmod(manifest, 0o444);
  try { run(1); } finally { await chmod(manifest, 0o666); }
  assert.deepEqual(await json(manifest), legacy);
  assert.equal(await readFile(lockfile, 'utf8'), originalLock);
  assert.equal((await json(pkg)).version, '1.0.0');
  assert.ok(!(await lstat(target)).isSymbolicLink());
  await assert.rejects(stat(local), { code: 'ENOENT' });
  run(0);
  await checkInstall();

  // DSH plugin add writes an absolute link. Keep it and its lockfile
  // specifier stable during a package upgrade and an interrupted uninstall.
  const managed = structuredClone(registered);
  managed.dependencies['dsh-memory'] = 'link:' + local.replaceAll('\\', '/');
  await writeFile(manifest, JSON.stringify(managed));
  const relativeLock = await readFile(lockfile, 'utf8');
  assert.ok(relativeLock.includes('        specifier: ' + registered.dependencies['dsh-memory']));
  const absoluteLock = relativeLock.replace(registered.dependencies['dsh-memory'], managed.dependencies['dsh-memory']);
  await writeFile(lockfile, absoluteLock);
  await writeFile(pkg, JSON.stringify({ name: 'dsh-memory', version: '1.0.0' }));
  run(0);
  await checkInstall(managed);
  assert.equal(await readFile(lockfile, 'utf8'), absoluteLock);
  await chmod(manifest, 0o444);
  try { run(1, '/uninstall'); } finally { await chmod(manifest, 0o666); }
  await checkInstall(managed);
  assert.equal(await readFile(lockfile, 'utf8'), absoluteLock);
  await unlink(target);
  run(0);
  await checkInstall(managed);
  run(0, '/uninstall');
  assert.equal(await readFile(lockfile, 'utf8'), originalLock);

  // Reproduce pnpm moving an unmanaged installation into .ignored.
  const ignored = join(profile, 'node_modules', '.ignored', 'dsh-memory');
  await mkdir(join(profile, 'node_modules', '.ignored'));
  await mkdir(target);
  await writeFile(pkg, JSON.stringify({ name: 'dsh-memory', version: '1.0.0' }));
  await rename(target, ignored);
  const emptyLock = "lockfileVersion: '9.0'\n\nimporters:\n\n  .: {}\n";
  await writeFile(lockfile, emptyLock);
  await writeFile(manifest, JSON.stringify(legacy));
  run(0);
  await checkInstall();
  assert.equal((await json(join(ignored, 'package.json'))).version, '1.0.0');
  assert.ok((await readFile(lockfile, 'utf8')).includes('      dsh-memory:'));
  run(0, '/uninstall');
  assert.equal(await readFile(lockfile, 'utf8'), emptyLock);
  assert.deepEqual(await json(manifest), original);
  assert.equal(await readFile(join(storage, 'memories.json'), 'utf8'), 'unchanged');
  assert.deepEqual(await readFile(join(storage, 'key.bin')), Buffer.alloc(32, 87));
  assert.ok(!(await readdir(profile)).some(name => /^\.dsh-memory-(stage|profile|link)-/.test(name)));
  console.log('Windows setup passed: empty PATH, Unicode, install, upgrade, migration, .ignored, managed links, rollback, foreign paths, downgrade refusal, uninstall, storage');
} finally {
  await rm(home, { recursive: true, force: true });
}
