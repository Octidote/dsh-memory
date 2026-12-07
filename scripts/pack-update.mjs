/**
 * Package the installed plugin files into a signed update bundle.
 *
 * The bundle carries a detached Ed25519 signature over the file manifest so the
 * client can verify authenticity, not just transfer integrity.
 *
 * Usage: npm run pack:update -- <path>/dsh-memory-update.json
 * The signing key is read from DSH_MEMORY_SIGNING_KEY (a PEM path or the PEM
 * itself). Without it the bundle cannot be published.
 */
import { createPrivateKey, sign } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { validateUpdate, updateSigningPayload } from '../lib/update.js';

const output = process.argv[2];
if (!output) throw new Error('Usage: npm run pack:update -- <path>/dsh-memory-update.json');

const keySource = process.env.DSH_MEMORY_SIGNING_KEY;
if (!keySource) {
  throw new Error('DSH_MEMORY_SIGNING_KEY is not set; the bundle must be signed before release');
}
const keyPem = keySource.includes('BEGIN PRIVATE KEY')
  ? keySource
  : await readFile(keySource, 'utf8');
const privateKey = createPrivateKey(keyPem);

const root = new URL('../', import.meta.url);
const entries = await readdir(new URL('lib/', root), { withFileTypes: true });
const paths = ['package.json', 'cordis.patch.yml', ...entries.filter((entry) => entry.isFile()).map((entry) => 'lib/' + entry.name)];
const files = Object.fromEntries(await Promise.all(paths.map(async (path) => [
  path,
  await readFile(new URL(path, root), 'utf8'),
])));
const bundle = { format: 1, files };
const { version } = JSON.parse(files['package.json']);
// Sign the manifest first, then verify the finished bundle exactly as the
// client will, so a packaging mistake fails here rather than on a user's disk.
bundle.signature = sign(null, updateSigningPayload(bundle), privateKey).toString('base64');
validateUpdate(bundle, version);
await writeFile(output, JSON.stringify(bundle), { flag: 'wx' });
console.log(`Packaged and signed dsh-memory v${version} -> ${output}`);
