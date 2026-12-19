import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { callApi, closeStore, makeTempHome, openStore, removeHome } from './helper.mjs';

const encode = (payload) => Buffer.from(JSON.stringify(payload)).toString('base64');
const execute = (ctx, cwd, args) => ctx.tools.get('memory').execute(args, {
  agent: { session: { id: 'test-session', header: { cwd } } },
});

async function scenario(t) {
  const home = await makeTempHome('dsh-memory-reliability-');
  process.env.DSH_HOME = home;
  const dir = join(home, 'storages', 'dsh-memory');
  let ctx = await openStore();
  t.after(async () => {
    await closeStore(ctx);
    await removeHome(home);
  });
  const api = (method, payload) => callApi(ctx, method, payload);
  return {
    home, dir, ctx, api,
    async restart() { await closeStore(ctx); ctx = await openStore(); },
    async all() { return (await api('list')).items.map((item) => item.text).sort(); },
    async restore(name) { return api('restore', { name, confirm: true }); },
    async seed(memories) {
      const { name } = await api('import', { data: encode({ memories }) });
      return api('restore', { name, confirm: true });
    },
  };
}

// Inject failures only in this test process and only at the specified file.
async function failWrite(matches, run) {
  const open = fs.open;
  let triggered = false;
  fs.open = async (file, flags, ...rest) => {
    if (flags === 'w' && matches(file)) {
      triggered = true;
      throw Object.assign(new Error('simulated disk failure'), { code: 'EIO' });
    }
    return open(file, flags, ...rest);
  };
  syncBuiltinESMExports();
  try {
    await run();
    assert.ok(triggered);
  } finally {
    fs.open = open;
    syncBuiltinESMExports();
  }
}

test('clear requires a readable safety copy', async (t) => {
  const { dir, api, all, restart } = await scenario(t);
  await api('add', { text: 'Keep me' });
  await failWrite((path) => path.startsWith(join(dir, 'backups', 'backup-')), () =>
    assert.rejects(api('clear', { confirm: true })));
  assert.deepEqual(await all(), ['Keep me']);
  await restart();
  assert.deepEqual(await all(), ['Keep me']);
  await api('clear', { confirm: true });
  await restart();
  assert.deepEqual(await all(), []);
  const backup = (await api('backups')).items.find((item) => item.reason === 'pre-clear');
  assert.equal((await api('verify', { name: backup.name })).count, 1);
});

test('an encrypted backup larger than 8 MiB round-trips through export/import', async (t) => {
  const { api, restore, seed } = await scenario(t);
  const memories = Array.from({ length: 600 }, (_, i) => ({
    id: 'long-' + i, text: '第' + i + '条样例。' + '用于测试本地备份大小的文本。'.repeat(245),
  }));
  await seed(memories);
  const { name, items } = await api('backup');
  assert.ok(items.find((item) => item.name === name).size > 8 * 1024 * 1024);
  assert.equal((await api('verify', { name })).count, memories.length);
  const { data } = await api('export', { name });
  const imported = await api('import', { data });
  await api('clear', { confirm: true });
  await restore(imported.name);
  const restored = await api('list', { limit: 1000 });
  assert.deepEqual(new Map(restored.items.map((m) => [m.id, m.text])), new Map(memories.map((m) => [m.id, m.text])));
});

test('restore commits at snapshot replacement and ignores the previous journal', async (t) => {
  const { dir, api, restore, all, restart } = await scenario(t);
  await api('add', { text: 'Alpha' });
  const { name } = await api('backup');
  await api('add', { text: 'Bravo' });
  const snapshot = join(dir, 'memories.json');
  await failWrite((file) => file.startsWith(snapshot + '.') && file.endsWith('.tmp'), () =>
    assert.rejects(restore(name), /simulated disk failure/));
  assert.deepEqual(await all(), ['Alpha', 'Bravo']);
  await restart();
  await api('add', { text: 'Charlie' });
  const journal = snapshot + '.journal.jsonl';
  const stale = await fs.readFile(journal);
  await failWrite((file) => file === journal, async () => {
    assert.equal((await restore(name)).restored, true);
  });
  assert.deepEqual(await all(), ['Alpha']);
  await api('add', { text: 'Delta' });
  await restart();
  assert.deepEqual(await all(), ['Alpha', 'Delta']);
  // Recreate the crash window even if a retry already swept the stale journal.
  await fs.appendFile(journal, stale);
  await restart();
  assert.deepEqual(await all(), ['Alpha', 'Delta']);
});

test('invalid and duplicate backup entries cannot replace live data', async (t) => {
  const { dir, api, all, restore, seed } = await scenario(t);
  await api('add', { text: 'Original' });
  const name = 'backup-20260101-000000-000-manual.json';
  for (const payload of [{}, { memories: [null, { text: ' ' }] }, [{ text: 'A' }, {}],
    [{ text: 'A' }, { text: 'A' }], [{ text: 42 }]]) {
    await assert.rejects(api('import', { data: encode(payload) }), { status: 400 });
    await fs.writeFile(join(dir, 'backups', name), JSON.stringify(payload));
    await assert.rejects(api('verify', { name }), { status: 400 });
    await assert.rejects(restore(name), { status: 400 });
    assert.deepEqual(await all(), ['Original']);
  }
  await seed([]);
  assert.deepEqual(await all(), []);
});

test('an explicit save at capacity survives eviction and restart', async (t) => {
  const { ctx, home, api, seed, restart } = await scenario(t);
  const notes = Array.from({ length: 2500 }, (_, i) => ({
    id: 'note-' + i, text: 'Observatory Orion ' + i, importance: 0.9, updatedAt: new Date().toISOString(),
  }));
  await seed(notes);
  const text = '白鹭湾会议约定';
  const result = await execute(ctx, home, { action: 'save', text });
  const id = result.match(/Saved memory #([^:]+)/)[1];
  assert.equal((await api('list', { query: text })).items[0]?.id, id);
  await restart();
  assert.equal((await api('list', { query: text })).items[0]?.id, id);
  assert.equal((await api('list')).total, 2500);
  await seed(notes.map((m) => ({ ...m, pinned: true })));
  await assert.rejects(api('add', { text }), { code: 'capacity' });
  assert.equal((await api('list')).stats.pinned, 2500);
});

test('model commands respect project scope, including prefixes and feedback', async (t) => {
  const { ctx, home, api } = await scenario(t);
  const a = join(home, 'a', 'repo');
  const b = join(home, 'b', 'repo');
  for (const path of [a, b]) await fs.mkdir(join(path, '.git'), { recursive: true });
  const text = 'NimbusOrchid';
  await execute(ctx, a, { action: 'save', text, scope: 'project' });
  const id = (await api('list')).items[0].id;
  for (const recallMode of ['legacy', 'hybrid']) {
    await api('config', { patch: { recallMode } });
    assert.match(await execute(ctx, a, { action: 'search', query: text }), /Found 1/);
    for (const cwd of [b, home]) {
      assert.match(await execute(ctx, cwd, { action: 'search', query: text }), /No memories/);
      await assert.rejects(execute(ctx, cwd, { action: 'feedback', id, verdict: 'useless' }), { code: 'not-found' });
      assert.match(await execute(ctx, cwd, { action: 'forget', id: id.slice(0, 8) }), /No memory/);
    }
  }
  assert.equal((await api('list')).items[0].feedbackUseless, 0);
  await execute(ctx, a, { action: 'save', scope: 'global', text: 'PolarisLedger' });
  assert.match(await execute(ctx, b, { action: 'search', query: 'PolarisLedger' }), /Found 1/);
  assert.match(await execute(ctx, a, { action: 'forget', id }), /Deleted/);
});

test('reader replays journal, follows config, restore and clear, then safely takes over', async (t) => {
  const { ctx, api, dir } = await scenario(t);
  await api('add', { text: 'Kite' });
  await assert.rejects(fs.stat(join(dir, 'memories.json')), { code: 'ENOENT' });
  const child = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { openStore, callApi, closeStore } from '${new URL('./helper.mjs', import.meta.url).href}';
    const reader = await openStore();
    const { total, stats } = await callApi(reader, 'list');
    console.log(JSON.stringify({ total, readOnly: stats.readOnly }));
    await closeStore(reader);
  `], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(child), { total: 1, readOnly: true });
  const reader = await openStore();
  const list = (payload) => callApi(reader, 'list', payload);
  try {
    const first = await list();
    assert.equal(first.stats.readOnly, true);
    assert.equal(first.total, 1);
    const { name } = await api('backup');
    await api('add', { text: 'Sparrow' });
    await api('config', { patch: { capture: false } });
    const updated = await list({ ifPageToken: first.pageToken });
    assert.equal(updated.total, 2);
    assert.equal(updated.stats.config.capture, false);
    assert.equal((await list({ ifPageToken: updated.pageToken })).unchanged, true);
    await api('clear', { confirm: true });
    assert.equal((await list()).total, 0);
    await api('restore', { name, confirm: true });
    assert.equal((await list()).total, 1);
    await api('add', { text: 'Last change' });
    await closeStore(ctx);
    await callApi(reader, 'add', { text: 'After handoff' });
    const final = await list();
    assert.equal(final.stats.readOnly, false);
    assert.equal(final.total, 3);
  } finally {
    await closeStore(reader);
  }
});

test('a save during restore is queued until the new pool is live', async (t) => {
  const { api, restore, all, restart, dir } = await scenario(t);
  await api('add', { text: 'First' });
  const { name } = await api('backup');
  await api('add', { text: 'Second' });
  const rename = fs.rename;
  let saving;
  fs.rename = async (source, target) => {
    if (target === join(dir, 'memories.json')) {
      saving = api('add', { text: 'Third' });
    }
    return rename(source, target);
  };
  syncBuiltinESMExports();
  try {
    await restore(name);
    assert.ok(saving);
    await saving;
  } finally {
    fs.rename = rename;
    syncBuiltinESMExports();
  }
  assert.deepEqual(await all(), ['First', 'Third']);
  await restart();
  assert.deepEqual(await all(), ['First', 'Third']);
});
