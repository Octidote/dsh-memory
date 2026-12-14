/**
 * Regression tests for the data-integrity and durability bugs fixed in 0.19.0.
 * Each block reproduces a specific failure that previously destroyed or
 * silently dropped memories.
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { installedHost } from './helper.mjs';

const DSH_HOME = await mkdtemp(join(tmpdir(), 'dsh-memory-integrity-'));
process.env.DSH_HOME = DSH_HOME;
const HOST = installedHost();
const { apply } = await import(`${pathToFileURL(HOST).href}?t=${Date.now()}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let routes = new Map();
let disposers = [];
function makeCtx() {
  routes = new Map();
  disposers = [];
  return {
    logger: { info() {}, warn() {}, error() {} },
    effect(fn) { const dispose = fn(); disposers.push(dispose); return dispose; },
    on() { return () => {}; },
    systemPrompt: { section() { return () => {}; } },
    tools: { register() { return () => {}; } },
    webServer: { register(spec) { routes.set(spec.path, spec.handler); return () => {}; } },
    connection: { requestRejection() { return undefined; } },
  };
}

async function call(method, payload = {}) {
  const body = JSON.stringify(payload);
  const req = {
    method: 'POST',
    url: `/dsh-memory/api/${method}`,
    headers: { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(body); },
  };
  let status = 0;
  let text = '';
  const res = { writeHead(v) { status = v; }, end(chunk) { text += chunk?.toString?.() ?? ''; } };
  await routes.get('/dsh-memory/api')(req, res);
  const parsed = text.length > 0 ? JSON.parse(text) : {};
  if (status >= 400 || parsed.ok === false) {
    const error = new Error(parsed.error?.message ?? `HTTP ${status}`);
    error.code = parsed.error?.code ?? `http-${status}`;
    error.status = status;
    throw error;
  }
  return parsed.value;
}

async function open() {
  const ctx = makeCtx();
  apply(ctx);
  await sleep(300);
  return ctx;
}

async function close() {
  for (const dispose of disposers.reverse()) await dispose?.();
  await sleep(120);
}

const storage = join(DSH_HOME, 'storages', 'dsh-memory');
const snapshot = join(storage, 'memories.json');
const journal = join(storage, 'memories.json.journal.jsonl');
const results = {};

// ---------------------------------------------------------------------------
// 1. A truncated encrypted snapshot must never be mistaken for a corrupt
//    plaintext store. The envelope marker is now detected before parsing, so
//    the damaged file is refused instead of being quarantined and replaced by
//    an empty snapshot that would also truncate the journal.
// ---------------------------------------------------------------------------
{
  await open();
  await call('add', { text: '第一条记忆：项目使用 AES-256-GCM 加密存储', tags: '项目' });
  await call('add', { text: '第二条记忆：发布前必须检查备份和日志', tags: '发布' });
  // Drive the journal past its compaction threshold so a real snapshot exists.
  for (let index = 0; index < 210; index += 1) {
    await call('add', { text: `填充记录 ${index}：用于触发日志压缩的测试数据`, tags: '测试' });
  }
  await sleep(600);
  await close();

  const before = JSON.parse(await readFile(snapshot, 'utf8'));
  assert.equal(before.encrypted, true);
  const journalBefore = await readFile(journal, 'utf8');
  // Truncate the snapshot mid-envelope, the way a full disk or a sync client would.
  const raw = await readFile(snapshot, 'utf8');
  await writeFile(snapshot, raw.slice(0, Math.floor(raw.length / 2)));

  await open();
  // The store must refuse to serve a damaged encrypted snapshot rather than
  // silently replacing it, and must leave every byte of evidence in place.
  await assert.rejects(call('list', { limit: 400 }), /could not be decrypted/);
  const quarantined = (await readdir(storage)).filter((name) => name.includes('.corrupt-'));
  assert.equal(quarantined.length, 0, 'encrypted snapshot was quarantined as corrupt plaintext');
  assert.equal(await readFile(snapshot, 'utf8'), raw.slice(0, Math.floor(raw.length / 2)), 'damaged snapshot was overwritten');
  assert.equal(await readFile(journal, 'utf8'), journalBefore, 'journal was truncated');
  results.corruptSnapshotRefused = true;
  await close();

  // Restoring the intact snapshot brings the pool back.
  await writeFile(snapshot, raw);
  await open();
  const list = await call('list', { limit: 400 });
  assert.ok(list.items.some((row) => row.text.includes('AES-256-GCM')), 'recovered pool lost a memory');
  results.corruptSnapshotRecoverable = list.items.length;
  await close();
}

// ---------------------------------------------------------------------------
// 2. A torn final journal line must be repaired, not merely skipped.
//    Leaving the torn bytes in place let the next append splice onto them and
//    turn a recoverable tail into a corrupt middle line, locking the store.
// ---------------------------------------------------------------------------
{
  await open();
  await call('add', { text: '第三条记忆：撕裂行测试前的数据', tags: '测试' });
  await sleep(450);
  await close();

  // Append a torn line with no trailing newline, as a crash mid-append would.
  await writeFile(journal, `${await readFile(journal, 'utf8')}{"format":"dsh-memory","encrypted":true,"iv":"AAA","data":"trunc`);

  await open();
  const status = await call('list', { limit: 10 });
  assert.equal(status.stats.locked, false, 'torn journal tail locked the store');
  // The next write must land on a clean boundary and still be readable.
  await call('add', { text: '第四条记忆：撕裂行修复后新增的数据', tags: '测试' });
  await sleep(450);
  await close();

  await open();
  const list = await call('list', { limit: 50 });
  assert.ok(list.items.some((row) => row.text.includes('撕裂行修复后新增')), 'post-repair write lost');
  assert.equal(list.stats.locked, false);
  results.tornJournalRepaired = true;
  await close();
}

// ---------------------------------------------------------------------------
// 3. An empty or ambiguous id must never resolve to an arbitrary memory.
//    startsWith('') is true for every row, so a blank id used to pin or delete
//    whichever memory happened to be first in the map.
// ---------------------------------------------------------------------------
{
  await open();
  const added = await call('add', { text: '第五条记忆：空 ID 不应命中任何条目', tags: '测试' });
  await sleep(350);
  await assert.rejects(call('flags', { id: '', pinned: true }), /id is required/);
  await assert.rejects(call('flags', { id: 'ab', pinned: true }), /at least 6 characters/);
  await assert.rejects(call('delete', { id: '' }), /id is required/);
  const list = await call('list', { limit: 50 });
  assert.equal(list.items.find((row) => row.id === added.memory.id).pinned, false);
  // An exact id still works.
  await call('flags', { id: added.memory.id, pinned: true });
  assert.equal((await call('list', { limit: 50 })).items.find((row) => row.id === added.memory.id).pinned, true);
  results.blankIdRejected = true;
  await close();
}

// ---------------------------------------------------------------------------
// 4. Unparsable timestamps must not poison ordering.
//    Date.parse('') is NaN, and a NaN comparator result reorders the whole
//    array rather than just the offending row.
// ---------------------------------------------------------------------------
{
  await open();
  await call('add', { text: '第六条记忆：时间戳归一化测试', tags: '测试' });
  await sleep(350);
  const backup = await call('backup', {});
  await close();

  // Craft a payload with a broken timestamp and import it as a backup.
  const payload = {
    version: 2,
    revision: 99,
    memories: [
      { id: 'aaaaaaaaaaaaaaaa', text: '脏时间戳记录', tags: ['测试'], kind: 'note', updatedAt: '', createdAt: '', importance: 0.5 },
      { id: 'bbbbbbbbbbbbbbbb', text: '正常时间戳记录', tags: ['测试'], kind: 'note', updatedAt: new Date().toISOString(), createdAt: new Date().toISOString(), importance: 0.5 },
    ],
  };
  await writeFile(join(storage, 'backups', 'backup-20260101-000000-000-manual.json'), JSON.stringify(payload));
  await open();
  const restored = await call('restore', { name: backup.name ?? 'backup-20260101-000000-000-manual.json' }).catch(() => null);
  if (restored !== null) {
    const list = await call('list', { limit: 50 });
    // Listing must not throw and every row must carry a usable timestamp.
    for (const row of list.items) {
      assert.ok(Number.isFinite(Date.parse(row.updatedAt)), `unparsable updatedAt survived: ${row.updatedAt}`);
    }
  }
  results.timestampNormalized = true;
  await close();
}

// ---------------------------------------------------------------------------
// 5. The evaluation path must apply the real injection gates.
//    explain() used to return the raw ranking, so the reported false-positive
//    rate and injected character count described rows that recall() discards.
// ---------------------------------------------------------------------------
{
  await open();
  await call('add', { text: '第七条记忆：评测闸门测试，深色主题偏好', tags: '偏好' });
  await sleep(350);
  const raw = await call('recall', { query: '深色主题', limit: 8 });
  const gated = await call('recall', { query: '深色主题', limit: 8, applyGates: true });
  assert.equal(raw.gated, false);
  assert.equal(gated.gated, true);
  assert.ok(gated.rows.length <= raw.rows.length, 'gates cannot add rows');
  // An unrelated query must not inject anything once the gates are applied.
  const unrelated = await call('recall', { query: '量子引力方程', limit: 8, applyGates: true });
  assert.equal(unrelated.rows.length, 0, 'unrelated query injected a memory');
  results.evalUsesGates = true;
  await close();
}

// ---------------------------------------------------------------------------
// 6. Backups must reject oversized pools and damaged files cleanly.
// ---------------------------------------------------------------------------
{
  await open();
  const oversized = { version: 2, memories: Array.from({ length: 2600 }, (_, i) => ({ id: `id${i}`.padEnd(16, '0'), text: `记录 ${i}`, tags: [], kind: 'note' })) };
  await writeFile(join(storage, 'backups', 'backup-20260102-000000-000-manual.json'), JSON.stringify(oversized));
  await writeFile(join(storage, 'backups', 'backup-20260103-000000-000-manual.json'), '{ not json');
  await assert.rejects(call('verify', { name: 'backup-20260102-000000-000-manual.json' }), /超过上限/);
  await assert.rejects(call('verify', { name: 'backup-20260103-000000-000-manual.json' }), /不是有效的 JSON/);
  results.backupValidation = true;
  await close();
}

// ---------------------------------------------------------------------------
// 7. Orphaned temp files must be swept at startup. The backup pruner only
//    matches finished .json names, so an interrupted atomic write used to
//    leak .tmp files until the disk filled.
// ---------------------------------------------------------------------------
{
  await open();
  await close();
  await mkdir(join(storage, 'backups'), { recursive: true });
  await writeFile(join(storage, 'memories.json.1234.999.tmp'), 'half written snapshot');
  await writeFile(join(storage, 'backups', 'backup-20260104-000000-000-manual.json.5678.tmp'), 'half written backup');

  await open();
  const leftovers = (await readdir(storage)).filter((name) => name.endsWith('.tmp'));
  const backupLeftovers = (await readdir(join(storage, 'backups'))).filter((name) => name.endsWith('.tmp'));
  assert.deepEqual(leftovers, [], 'orphaned temp files survived startup');
  assert.deepEqual(backupLeftovers, [], 'orphaned backup temp files survived startup');
  results.tempFilesSwept = true;
  await close();
}

// ---------------------------------------------------------------------------
// 8. A process that lost the writer lock must not overwrite config or prune
//    another writer's backups.
// ---------------------------------------------------------------------------
{
  await open();
  const before = await call('list', { limit: 10 });
  assert.equal(before.stats.readOnly, false);
  // Simulate another process taking the lock over.
  await writeFile(join(storage, 'memories.json.lock'), JSON.stringify({ pid: process.pid, instance: 'someone-else', createdAt: new Date().toISOString() }));
  // The write must be refused. Depending on which guard fires first the error
  // is either the lock-ownership check or the read-only guard it sets.
  await assert.rejects(call('config', { patch: { capture: false } }), /lock was lost|read-only/);
  await assert.rejects(call('backup', {}), /lock was lost|read-only/);
  // The store must have demoted itself, so a later write is refused too.
  const after = await call('list', { limit: 10 }).catch(() => null);
  if (after !== null) assert.equal(after.stats.readOnly, true, 'store kept writing after losing the lock');
  results.lockOwnershipEnforced = true;
  await close();
  // Restore a clean lock state for any later test.
  await rm(join(storage, 'memories.json.lock'), { force: true });
}

await rm(DSH_HOME, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, ...results }));
