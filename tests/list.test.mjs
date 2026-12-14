import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { callApi, closeStore, makeTempHome, openStore, removeHome } from './helper.mjs';

const home = await makeTempHome('dsh-memory-list-');
process.env.DSH_HOME = home;
const storage = join(home, 'storages', 'dsh-memory');
const fixtureSize = 1203;
const memories = Array.from({ length: fixtureSize }, (_, index) => ({
  id: 'row-' + String(index).padStart(4, '0'),
  text: index === 0 ? 'Meteor Ledger' : 'Fixture entry ' + index,
  tags: index === 1 ? ['OldTag'] : [],
  category: index <= 1 ? 'project' : 'fact',
  createdAt: new Date(Date.UTC(2025, 0, 1) + index * 1000).toISOString(),
  // Include a timestamp tie across the first page boundary.
  updatedAt: new Date(Date.UTC(2025, 0, 1) + (index === 1152 ? 1153 : index) * 1000).toISOString(),
  projectKey: null,
  blocked: index === 1,
}));

let ctx;
try {
  await mkdir(storage, { recursive: true });
  await writeFile(join(storage, 'memories.json'), JSON.stringify({ version: 1, memories }));
  ctx = await openStore();
  const list = (payload) => callApi(ctx, 'list', payload);

  const first = await list({ limit: 50 });
  const second = await list({ limit: 50, offset: 50 });
  assert.equal(first.total, fixtureSize);
  assert.equal(first.stats.count, fixtureSize);
  assert.equal(first.items.length, 50);
  assert.equal(second.items.length, 50);
  assert.equal(second.offset, 50);
  assert.equal(first.items.at(-1).id, 'row-1152');
  assert.equal(second.items[0].id, 'row-1153');
  assert.equal(new Set([...first.items, ...second.items].map(({ id }) => id)).size, 100);
  const last = await list({ limit: 50, offset: 1200 });
  assert.deepEqual(last.items.map(({ id }) => id), ['row-0002', 'row-0001', 'row-0000']);

  const oldText = await list({ query: '  METEOR ledger ', limit: 50 });
  assert.deepEqual(oldText.items.map(({ id }) => id), ['row-0000']);
  assert.equal(oldText.total, 1);
  const oldTag = await list({ query: 'oldtag', category: 'project' });
  assert.equal(oldTag.items[0].id, 'row-0001');
  assert.equal(oldTag.items[0].blocked, true, 'blocked entries must remain manageable in the sidebar');
  const byLabel = await list({ query: '项目', category: 'project', limit: 1, offset: 1 });
  assert.equal(byLabel.total, 2);
  assert.equal(byLabel.items[0].id, 'row-0000');
  const combined = await list({ query: 'meteor ledger', category: 'fact' });
  assert.equal(combined.total, 0);
  assert.deepEqual(combined.items, []);

  const unchanged = await list({ limit: 50, ifPageToken: first.pageToken });
  assert.equal(unchanged.unchanged, true);
  assert.equal(Object.hasOwn(unchanged, 'items'), false);
  const differentPage = await list({ limit: 50, offset: 50, ifPageToken: first.pageToken });
  assert.equal(differentPage.items.length, 50);
  const differentQuery = await list({ limit: 50, query: 'Meteor Ledger', ifPageToken: first.pageToken });
  assert.equal(differentQuery.items[0].id, 'row-0000');
  await callApi(ctx, 'flags', { id: 'row-0000', pinned: true });
  const updated = await list({ query: 'meteor ledger', limit: 50, ifPageToken: oldText.pageToken });
  assert.equal(updated.items[0].pinned, true);
  const current = await list({ category: 'project', limit: 1, offset: 1 });
  assert.equal(current.offset, 1);
  await callApi(ctx, 'delete', { id: 'row-0001' });
  const clamped = await list({ category: 'project', limit: 1, offset: 1, ifPageToken: current.pageToken });
  assert.equal(clamped.offset, 0);
  assert.equal(clamped.total, 1);
  assert.equal(clamped.items[0].id, 'row-0000');
} finally {
  if (ctx !== undefined) await closeStore(ctx);
  await removeHome(home);
}

console.log(JSON.stringify({ ok: true, pool: fixtureSize, fullSearch: true, pagination: true, conditionalRefresh: true }));
