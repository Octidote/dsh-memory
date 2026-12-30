// Build on Windows with the in-box .NET Framework compiler. The resulting
// WinExe carries only runtime files. No shell or runtime download.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform !== 'win32' || !process.argv[2]) {
  throw new Error('Usage on Windows: node scripts/pack-windows.mjs <output.exe>');
}
const output = resolve(process.argv[2]);
if (!/\.exe$/i.test(output) || existsSync(output)) throw new Error('Choose a new .exe output path');
const compiler = ['Framework64', 'Framework'].map(dir =>
  join(process.env.SystemRoot, 'Microsoft.NET', dir, 'v4.0.30319', 'csc.exe')).find(existsSync);
if (!compiler) throw new Error('.NET Framework compiler not found');
const root = fileURLToPath(new URL('../', import.meta.url));
const paths = ['package.json', 'cordis.patch.yml', 'lib/index.js', 'lib/client.js',
  'lib/knowledge.js', 'lib/consolidation.js',
  'lib/update.js', 'lib/graph3d.html', 'lib/graph3d.css', 'lib/graph3d.js'];
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid version');
const temp = await mkdtemp(join(tmpdir(), 'dsh-build-'));
try {
  const generated = join(temp, 'Payload.cs');
  const hashes = await Promise.all(paths.map(async path =>
    createHash('sha256').update(await readFile(join(root, path))).digest('hex')));
  const strings = list => list.map(item => JSON.stringify(item)).join(', ');
  await writeFile(generated, [
    '[assembly: System.Reflection.AssemblyTitle("dsh-memory Setup")]',
    '[assembly: System.Reflection.AssemblyProduct("dsh-memory")]',
    '[assembly: System.Reflection.AssemblyVersion("' + version + '.0")]',
    'static class Payload {',
    '  internal const string Version = "' + version + '";',
    '  internal static readonly string[] Paths = { ' + strings(paths) + ' };',
    '  internal static readonly string[] Hashes = { ' + strings(hashes) + ' };',
    '}',
  ].join('\n'));
  execFileSync(compiler, [
    '/nologo', '/target:winexe', '/platform:anycpu', '/optimize+', '/codepage:65001',
    '/reference:System.Windows.Forms.dll', '/reference:System.Web.Extensions.dll',
    '/win32manifest:' + join('scripts', 'windows', 'app.manifest'), '/out:' + output,
    ...paths.map((path, i) => '/resource:' + join(path) + ',file' + i),
    join('scripts', 'windows', 'Setup.cs'), join('scripts', 'windows', 'Junction.cs'),
    join('scripts', 'windows', 'ProfileLock.cs'), generated,
  ], { cwd: root, stdio: 'inherit', windowsHide: true });
  console.log('Built dsh-memory ' + version + ' -> ' + output);
} finally {
  await rm(temp, { recursive: true, force: true });
}
