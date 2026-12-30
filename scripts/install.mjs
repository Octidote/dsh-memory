/**
 * Install dsh-memory into a DSH profile.
 *
 * Keep the physical package inside its profile so DSH's ESM loader can
 * resolve @deepseek-ai/* even when the source checkout is elsewhere.
 *
 * Usage: node scripts/install.mjs [profile]   (default: desktop)
 */
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '..');
const profileName = process.argv[2] ?? 'desktop';
const dshHome = process.env.DSH_HOME ?? join(process.env.USERPROFILE ?? process.env.HOME ?? '', '.dsh');
const profile = join(dshHome, 'profiles', profileName);
const target = join(profile, 'node_modules', 'dsh-memory');

// A second file-copy installer would destroy the managed junction on an
// upgrade. Use the identical offline transaction for Windows desktop builds.
if (process.platform === 'win32' && profileName.toLowerCase() === 'desktop') {
  const temp = await mkdtemp(join(tmpdir(), 'dsh-memory-source-'));
  try {
    const exe = join(temp, 'setup.exe');
    execFileSync(process.execPath, [join(here, 'pack-windows.mjs'), exe], {
      cwd: source, windowsHide: true, stdio: 'inherit',
    });
    execFileSync(exe, ['/quiet'], { windowsHide: true, env: { ...process.env, DSH_HOME: dshHome } });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
  console.log('installed dsh-memory -> ' + target + '; restart DeepSeek Harness to load the plugin.');
  process.exit(0);
}

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const entry of ['package.json', 'cordis.patch.yml']) {
  await cp(join(source, entry), join(target, entry));
}
await cp(join(source, 'lib'), join(target, 'lib'), { recursive: true });

const manifestPath = join(profile, 'package.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
manifest.dsh ??= {};
manifest.dsh.profile ??= {};
manifest.dsh.profile.bundles ??= [];
if (!manifest.dsh.profile.bundles.includes('dsh-memory')) manifest.dsh.profile.bundles.push('dsh-memory');
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`installed dsh-memory -> ${target}`);
console.log(`profile bundles: ${manifest.dsh.profile.bundles.length}`);
console.log('restart DeepSeek Harness to load the plugin.');
