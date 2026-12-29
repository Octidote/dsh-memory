import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { callApi, closeStore, makeTempHome, openStore, removeHome, runPreStep } from './helper.mjs';

const DAY = 86400000;
const details = [
  '用户：先检查灯塔的外墙，记录施工班组名单和施工流程，核实天气情况。',
  '临时材料必须搬到仓库，现场留一名联络员。下周按时召开项目例会。',
  '后续天气不稳定，行前再确认道路情况。请把此前的所有材料整理到目录。',
  '\n助手：灯塔观测仪的校准编号是 Beacon4721，禁止更换镜头。',
].join('');

async function fixture(t, rows) {
  const home = await makeTempHome('dsh-life-');
  process.env.DSH_HOME = home;
  const dir = join(home, 'storages', 'dsh-memory');
  await mkdir(dir, { recursive: true });
  const now = Date.now();
  const memories = rows.map(({ days, ...row }, i) => {
    const at = new Date(now - days * DAY).toISOString();
    return { id: 'item-' + i, kind: 'episode', text: details + i, createdAt: at, updatedAt: at, ...row };
  });
  await writeFile(join(dir, 'memories.json'), JSON.stringify({ version: 1, memories }));
  let ctx = await openStore();
  t.after(async () => { await closeStore(ctx); await removeHome(home); });
  const api = (method, payload) => callApi(ctx, method, payload);
  await api('config', { patch: { capture: false } });
  const item = async id => (await api('list')).items.find(row => row.id === id);
  let n = 0;
  async function ask(query, cwd) {
    const decision = await runPreStep(ctx, {
      agent: { session: { id: 'prompt-' + ++n, header: { cwd } } }, step: 1, turn: 1,
      messages: [{ id: String(n), role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: query }] }],
    });
    return decision.messages.filter(m => m.source?.kind === 'plugin:dsh-memory')
      .flatMap(m => m.content).map(block => block.text).join('\n');
  }
  const save = (text, cwd) => ctx.tools.get('memory').execute({ action: 'save', text, scope: 'project' },
    { agent: { session: { id: 'writer', header: { cwd } } } });
  return { api, item, ask, dir, save, async restart() { await closeStore(ctx); ctx = await openStore(); } };
}

test('project work resumes after months or years with the same scope and full saved content', async t => {
  const cwd = join(process.env.TEMP ?? process.cwd(), 'dsh-retention-fixture', 'project');
  const source = { cwd };
  const text = '白桦项目的验收标准必须保留离线导出能力。';
  const { item, ask, restart, save, api } = await fixture(t, [
    { source, days: 180, text: '春季联调依赖于仿真设备。' },
    { source, days: 365, text: '美术资源已完成交接。' },
    { source, days: 730, kind: 'note', text },
    { source, days: 450, text: '设计稿存在共享盘中。' },
    { source, days: 900, text: '初版原型完成了。' },
    { source, days: 1800, kind: 'note', text: '图纸用中文标注。' },
    { days: 365, kind: 'note', text: '默认用中文交流。' },
  ]);
  const stages = ['long', 'long', 'long', 'sleeping', 'archived', 'archived', 'long'];
  for (const [i, stage] of stages.entries()) assert.equal((await item('item-' + i)).stage, stage);
  await restart();
  assert.equal(await ask('白桦项目的验收标准是什么？', cwd + '-other'), '');
  assert.match(await ask('白桦项目的验收标准是什么？', cwd), /保留离线导出能力/);
  await save('白桦项目的验收标准必须保留离线导入能力。', cwd);
  assert.equal((await api('list', { query: '白桦项目' })).total, 2);
  await save('美术资源已完成交接。', cwd);
  assert.equal((await item('item-1')).retentionScale, 10);
});

test('a full pool cannot silently discard project notes or let background traffic replace requirements', async t => {
  const projectKey = 'directory:project';
  const { api, ask, restart, dir } = await fixture(t, [
    ...Array.from({ length: 2499 }, (_, i) => ({
      kind: 'note', projectKey, days: 3000, importance: 0.05, text: 'ArchiveSpec ' + i,
    })),
    { days: 730, projectKey, importance: 0.05, text: '用户：上线必须兼容旧格式。' },
  ]);
  await api('config', { patch: { capture: true } });
  await ask('请把今天讨论的配色方案整理成一个简短的清单。');
  assert.equal((await api('list', { query: '兼容旧格式' })).total, 1);
  await api('add', { text: '手动保存的重要记录', cwd: dir });
  await restart();
  assert.equal((await api('list', { query: 'ArchiveSpec' })).total, 2499);
  assert.equal((await api('list', { query: '手动保存' })).items[0].scope, 'project');
  await assert.rejects(api('add', { text: '池满时保留原项目' }), { code: 'capacity' });
});

test('effective age controls reversible previews and light, pinned items stay bright', async t => {
  const { api, item } = await fixture(t, [
    ...[1, 7, 30, 90, 180].map(days => ({ days })), { days: 500, pinned: true },
  ]);
  const graph = await api('graph');
  const expected = ['fresh', 'active', 'long', 'sleeping', 'archived', 'pinned'];
  let previous = Infinity;
  for (const [i, stage] of expected.entries()) {
    const row = await item('item-' + i);
    assert.equal(row.stage, stage);
    assert.equal(row.text, details + i);
    if (i >= 2 && i <= 4) assert.ok(row.summary.length <= [120, 80, 56][i - 2]);
    else assert.equal(row.summary, undefined);
    const star = graph.nodes.find(node => node.id === row.id);
    assert.equal(star.brightness, row.brightness);
    if (i === 5) assert.equal(star.brightness, 1);
    else assert.ok(star.brightness < previous);
    previous = star.brightness;
  }
  const { items } = await api('list', { query: '施工班组' });
  assert.equal(items.length, 6);
  assert.ok(items.every(row => !row.summary && row.text.includes('施工班组')));
  assert.deepEqual(await api('lights', { lightToken: graph.lightToken, ids: ['item-4'] }), { unchanged: true });
});

for (const recallMode of ['legacy', 'hybrid']) {
  test(recallMode + ' only an actual relevant turn wakes a record and preserves the matching sentence', async t => {
    const { api, item, ask, restart, dir } = await fixture(t, [{ days: 365, text: details }]);
    await api('config', { patch: { recallMode } });
    const query = '灯塔观测仪的校准编号是什么？';
    const before = await api('graph');
    const preview = await api('recall', { query, applyGates: true });
    assert.equal(preview.rows[0].stage, 'archived');
    assert.match(preview.rows[0].text, /助手：灯塔观测仪.*Beacon4721/);
    assert.equal((await api('recall', { query: '那怎么设置？', context: query, applyGates: true })).rows.length, 0);
    assert.equal(await ask('怎么校准钢琴的音高？'), '');
    assert.equal((await item('item-0')).strength, 0);
    const injected = await ask(query);
    assert.match(injected, /助手：灯塔观测仪.*Beacon4721/);
    assert.doesNotMatch(injected, /施工班组/);
    const lights = await api('lights', { ids: ['item-0'], lightToken: before.lightToken });
    assert.equal(lights.nodes[0].stage, 'fresh');
    assert.equal(lights.nodes[0].brightness, 1);
    await ask(query);
    await restart();
    const after = await item('item-0');
    assert.equal(after.strength, 1, 'rapid repetition must not inflate strength');
    assert.equal(after.stage, 'fresh');
    assert.equal(after.text, details);
    assert.ok(after.hits >= 2);
    for (const name of ['memories.json', 'memories.json.journal.jsonl']) {
      assert.ok(!(await readFile(join(dir, name), 'utf8')).includes('Beacon4721'));
    }
  });
}

test('an identifier at the end of an unbroken paragraph survives compression and the next turn', async t => {
  const text = '用户：' + '巡检时需要查看沿岸设备的外观和状态，'.repeat(15)
    + '北塔的设备编号是 Polar9942，禁止断电。';
  const { item, ask } = await fixture(t, [{ days: 280, text }]);
  for (let i = 0; i < 2; i++) {
    assert.match(await ask('查询设备 Polar9942 的使用要求'), /用户：.*Polar9942，禁止断电/);
  }
  assert.equal((await item('item-0')).text, text);
});

test('reinforcement extends retention, is capped and survives a manual wake', async t => {
  const { item, api, restart } = await fixture(t, [
    { days: 120, strength: 2 }, { days: 120 }, { days: 250, strength: 4 },
  ]);
  assert.equal((await item('item-0')).stage, 'long');
  assert.equal((await item('item-1')).stage, 'sleeping');
  await api('feedback', { id: 'item-1', verdict: 'useful' });
  await api('wake', { id: 'item-2' });
  await restart();
  assert.equal((await item('item-1')).strength, 1);
  assert.equal((await item('item-2')).strength, 4);
  assert.equal((await item('item-2')).stage, 'fresh');
  assert.equal((await item('item-2')).text, details + '2');
});

test('waking cannot restore a blocked or suppressed record or cross projects', async t => {
  const { api, ask, item } = await fixture(t, [
    { days: 350, blocked: true, supersededBy: 'new-id' },
    { days: 350, feedbackUseless: 3 },
    { days: 350, projectKey: 'folder:elsewhere' },
  ]);
  for (const id of ['item-0', 'item-1']) await assert.rejects(api('wake', { id }), /恢复/);
  assert.equal(await ask('灯塔观测仪的校准编号是什么？'), '');
  for (const id of ['item-0', 'item-1', 'item-2']) assert.equal((await item(id)).strength, 0);
  const { nodes } = await api('lights', { ids: ['item-0'] });
  assert.equal(nodes.length, 0);
});
