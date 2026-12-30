import { createHash, createPublicKey, verify } from 'node:crypto';
import { lstat, mkdir, mkdtemp, open, readFile, rename, rm } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = 'Octidote/dsh-memory';
const ASSET = 'dsh-memory-update.json';
const MAX_BYTES = 4 * 1024 * 1024;
const CHECK_INTERVAL = 15 * 60 * 1000;
const REQUIRED_FILES = [
  'lib/knowledge.js', 'lib/consolidation.js',
  'package.json', 'cordis.patch.yml', 'lib/index.js', 'lib/client.js',
  'lib/update.js', 'lib/graph3d.html', 'lib/graph3d.css', 'lib/graph3d.js',
];
const VERSION = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
// The GitHub-provided digest only proves the bytes arrived intact: it travels
// in the same response as the asset, so a compromised account or a hijacked
// release can publish a matching digest for an arbitrary payload. The bundle is
// therefore signed with an offline Ed25519 key and verified against the public
// key pinned here.
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAkL53UVwKoffSuaN6BGkSYDE0WGHjsFF70CrlzVk98qY=
-----END PUBLIC KEY-----`;
const SIGNATURE_ALGORITHM = 'ed25519';

function isNewer(next, current) {
  if (!VERSION.test(next) || !VERSION.test(current)) return false;
  const installed = current.split('.').map(Number);
  const difference = next.split('.').map((part, index) => Number(part) - installed[index]);
  return difference.find((value) => value !== 0) > 0;
}

/**
 * Canonical bytes that the release signature covers: the sorted file manifest.
 * Signing this rather than the raw JSON keeps verification independent of
 * whitespace and key order in the uploaded bundle.
 */
export function updateSigningPayload(bundle) {
  const files = bundle?.files;
  if (files === null || typeof files !== 'object' || Array.isArray(files)) return null;
  const canonical = Object.keys(files).sort().map((name) => `${name}\u0000${createHash('sha256').update(files[name], 'utf8').digest('hex')}`);
  return Buffer.from(`${bundle.format}\u0000${canonical.join('\n')}`, 'utf8');
}

/**
 * Verify the detached Ed25519 signature over the file manifest. A bundle
 * without a valid signature is rejected even when its GitHub digest matches:
 * the digest proves integrity of the transfer, not authenticity of the release.
 */
export function verifyUpdateSignature(bundle) {
  const signature = bundle?.signature;
  if (typeof signature !== 'string' || !/^[A-Za-z0-9+/]{64,}={0,2}$/.test(signature)) return false;
  const payload = updateSigningPayload(bundle);
  if (payload === null) return false;
  try {
    return verify(null, payload, createPublicKey(PUBLIC_KEY), Buffer.from(signature, 'base64'));
  } catch {
    return false;
  }
}

export function validateUpdate(bundle, version, { requireSignature = true } = {}) {
  const files = bundle?.files;
  if (bundle?.format !== 1 || files === null || typeof files !== 'object' || Array.isArray(files)
    || !REQUIRED_FILES.every((file) => Object.hasOwn(files, file))
    || !Object.entries(files).every(([file, content]) => typeof content === 'string'
      && (REQUIRED_FILES.includes(file) || /^lib\/[a-z0-9][a-z0-9._-]*\.(?:js|css|html)$/i.test(file)))
    || new Set(Object.keys(files).map((file) => file.toLowerCase())).size !== Object.keys(files).length) {
    throw new Error('更新包文件清单无效');
  }
  if (requireSignature && !verifyUpdateSignature(bundle)) {
    throw new Error('更新包签名校验失败');
  }
  const manifest = JSON.parse(files['package.json']);
  if (manifest.name !== 'dsh-memory' || manifest.version !== version
    || manifest.main !== 'lib/index.js' || manifest.dsh?.bundle?.patch !== './cordis.patch.yml') {
    throw new Error('更新包与发布版本不匹配');
  }
  return files;
}

async function readAsset(response, size) {
  if (!response.ok || response.body === null) throw new Error(`下载更新失败（HTTP ${response.status}）`);
  const chunks = [];
  let received = 0;
  for await (const chunk of response.body) {
    received += chunk.length;
    if (received > size) throw new Error('更新包超出发布大小');
    chunks.push(chunk);
  }
  if (received !== size) throw new Error('更新包下载不完整');
  return Buffer.concat(chunks);
}

async function replacePlugin(root, files, installedVersion) {
  const parent = dirname(root);
  if (basename(root) !== 'dsh-memory' || basename(parent) !== 'node_modules') {
    throw new Error('请在 DSH 已安装的插件中更新');
  }
  const work = join(parent, '.dsh-memory-update');
  const backup = join(work, 'previous');
  await mkdir(work, { recursive: true });
  if (!(await pathExists(root)) && await pathExists(backup)) {
    await rename(backup, root);
  }
  // Only clean up our own transaction. Users may also keep manual backups here.
  const transaction = await mkdtemp(join(work, 'install-'));
  const stage = join(transaction, 'next');
  const older = join(transaction, 'older');
  let preserve = false;
  try {
    const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
    if (manifest.name !== 'dsh-memory' || manifest.version !== installedVersion) {
      throw new Error('磁盘上的插件版本已变化，请重启 DSH');
    }
    await mkdir(join(stage, 'lib'), { recursive: true });
    for (const [file, content] of Object.entries(files)) {
      // Each staged file is fsynced before the swap so a power loss cannot leave
      // a zero-length file inside a directory that is already live.
      const handle = await open(join(stage, file), 'wx');
      try {
        await handle.writeFile(content, 'utf8');
        await handle.sync();
      } finally {
        await handle.close();
      }
    }
    // Windows cannot rename a directory over an existing previous version.
    // Keep both copies until the new build has taken its place.
    const rotate = await pathExists(backup);
    if (rotate) {
      if (!(await lstat(backup)).isDirectory()
        || JSON.parse(await readFile(join(backup, 'package.json'), 'utf8')).name !== 'dsh-memory') {
        throw new Error(`回滚目录不是 dsh-memory 备份，请检查 ${backup}`);
      }
      await rename(backup, older);
    }
    let moved = false;
    try {
      await rename(root, backup);
      moved = true;
      await rename(stage, root);
    } catch (error) {
      try {
        if (moved) await rename(backup, root);
        if (rotate) await rename(older, backup);
      } catch (recoveryError) {
        preserve = true;
        throw new Error(`更新恢复失败，请检查 ${backup} 和 ${transaction}`, { cause: recoveryError });
      }
      throw error;
    }
  } finally {
    if (!preserve) {
      await rm(transaction, { recursive: true, force: true }).catch(() => {});
    }
  }
}

async function pathExists(target) {
  try {
    await lstat(target);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export function createUpdater({
  root = resolve(fileURLToPath(new URL('../', import.meta.url))),
  request = globalThis.fetch,
} = {}) {
  const current = readFile(join(root, 'package.json'), 'utf8').then((text) => JSON.parse(text).version);
  let lastCheck = 0;
  let lookup;
  let installing;
  let pendingVersion = null;

  async function latest(currentVersion) {
    const response = await request(`https://api.github.com/repos/${REPOSITORY}/releases/latest`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'dsh-memory' },
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`检查更新失败（HTTP ${response.status}）`);
    const release = await response.json();
    const version = typeof release.tag_name === 'string' ? release.tag_name.replace(/^v/, '') : '';
    if (release.draft || release.prerelease || !isNewer(version, currentVersion)) return null;
    const tag = release.tag_name;
    const url = `https://github.com/${REPOSITORY}/releases/download/${tag}/${ASSET}`;
    const asset = release.assets?.find((item) => item.name === ASSET && item.state === 'uploaded'
      && item.browser_download_url === url && /^sha256:[a-f0-9]{64}$/.test(item.digest)
      && Number.isInteger(item.size) && item.size > 0 && item.size <= MAX_BYTES);
    return asset ? { version, url, size: asset.size, digest: asset.digest.slice(7) } : null;
  }

  function check(currentVersion) {
    if (lookup === undefined || Date.now() - lastCheck >= CHECK_INTERVAL) {
      lastCheck = Date.now();
      // A rejected lookup must not be cached, or one network hiccup makes every
      // status poll throw for the next 15 minutes.
      lookup = latest(currentVersion).catch((error) => {
        lookup = undefined;
        throw error;
      });
    }
    return lookup;
  }

  return {
    async status() {
      const currentVersion = await current;
      if (pendingVersion !== null) return { currentVersion, availableVersion: null, pendingVersion };
      try {
        const release = await check(currentVersion);
        return { currentVersion, availableVersion: release?.version ?? null, pendingVersion };
      } catch (error) {
        return { currentVersion, availableVersion: null, pendingVersion, error: error?.message ?? '检查更新失败' };
      }
    },
    async install(expectedVersion) {
      if (pendingVersion !== null) return { pendingVersion };
      if (installing !== undefined) return installing;
      installing = (async () => {
        const currentVersion = await current;
        const release = await check(currentVersion);
        if (release === null || release.version !== expectedVersion) {
          throw new Error('可用版本已变化，请重新检查更新');
        }
        const response = await request(release.url, { signal: AbortSignal.timeout(30000) });
        const bytes = await readAsset(response, release.size);
        if (createHash('sha256').update(bytes).digest('hex') !== release.digest) {
          throw new Error('更新包校验失败');
        }
        const files = validateUpdate(JSON.parse(bytes.toString('utf8')), release.version);
        await replacePlugin(root, files, currentVersion);
        pendingVersion = release.version;
        return { pendingVersion };
      })();
      try {
        return await installing;
      } finally {
        installing = undefined;
      }
    },
  };
}
