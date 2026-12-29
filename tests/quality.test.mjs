import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { callApi, closeStore, makeTempHome, openStore, removeHome, runPreStep } from './helper.mjs';

async function fixture(t) {
  const home = await makeTempHome('dsh-quality-');
  process.env.DSH_HOME = home;
  const a = join(home, 'A'), b = join(home, 'B');
  await mkdir(a);
  await mkdir(b);
  let ctx = await openStore();
  t.after(async () => { await closeStore(ctx); await removeHome(home); });
  let counter = 0;
  const api = (method, params) => callApi(ctx, method, params);
  const tool = (args, cwd = a) => ctx.tools.get('memory').execute(args, { agent: { session: { id: 'writer', header: { cwd } } } });
  const list = async () => (await api('list')).items;
  async function user(text, cwd = a, id = 'user-' + ++counter) {
    const decision = await runPreStep(ctx, {
      agent: { session: { id, header: { cwd } } }, step: 1, turn: 1,
      messages: [{ id: 'm-' + ++counter, role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] }],
    });
    return decision.messages.filter(m => m.source?.kind === 'plugin:dsh-memory')
      .flatMap(m => m.content).map(block => block.text).join('\n');
  }
  function reply(id, text) {
    ctx.listeners.get('session/event')[0]({ id, header: { cwd: a } }, {
      type: 'assistant/message',
      data: { message: { id: 'r-' + ++counter, role: 'assistant', source: { kind: 'model' }, content: [{ type: 'text', text }] } },
    });
  }
  return { a, b, api, tool, list, user, reply, async restart() { await closeStore(ctx); ctx = await openStore(); } };
}

test('capture filters chatter and redacted fragments but retains short settings and explicit notes', async t => {
  const { list, user, tool, reply } = await fixture(t);
  for (const text of ['好的，那就按你说的做吧。', '收到，辛苦你了，谢谢！', 'Thank you very much! Please continue.',
    'https://example.test/path?token=sample', '```js\nconsole.log("sample")\n```', '好好好好好好好好好好']) await user(text);
  reply('empty', '好的，没问题，谢谢，知道了！'.repeat(6));
  assert.deepEqual((await list()).map(row => row.text), []);
  await user('端口是8080');
  await user('谢谢，之后所有交付的设计图都用矢量格式。');
  await tool({ action: 'save', text: '继续' });
  assert.equal((await list()).length, 3);
});

test('corrections survive restart and restore, and never silence a different project or a global', async t => {
  const { a, b, api, tool, list, user, reply, restart } = await fixture(t);
  await tool({ action: 'save', text: '默认编辑器是 TextMate', scope: 'global' });
  await tool({ action: 'save', text: '默认编辑器是 Emacs' }, b);
  await user('默认编辑器是 Atom', a, 'old');
  reply('old', '这是当前确定的编辑器。'.repeat(8));
  const old = (await list()).find(row => row.text.includes('Atom'));
  assert.equal(old.kind, 'episode');
  await api('flags', { id: old.id, pinned: true });
  for (const text of ['默认编辑器是 Vim 吗？', '默认编辑器改为 Vim 试试', '默认编辑器是 Vim，还是其他的？', '默认编辑器改为 Vim 的话如何？']) await user(text);
  assert.equal((await list()).find(m => m.id === old.id).blocked, false);
  await user('更正：默认编辑器改为 Cursor。');
  await restart();
  const rows = await list();
  assert.deepEqual(rows.filter(row => row.superseded).map(m => m.id), [old.id]);
  assert.ok(!(await api('graph')).nodes.some(m => m.id === old.id));
  assert.doesNotMatch(await user('你好'), /Atom/);
  for (const recallMode of ['legacy', 'hybrid']) {
    await api('config', { patch: { recallMode, capture: false } });
    const search = await tool({ action: 'search', query: '默认编辑器' });
    assert.match(search, /Cursor/);
    assert.doesNotMatch(search, /Atom|Emacs/);
    assert.doesNotMatch(await user('默认编辑器是什么？'), /Atom|Emacs/);
    assert.match(await tool({ action: 'search', query: '默认编辑器' }, b), /Emacs/);
  }
  const backup = await api('backup');
  await api('flags', { id: old.id, blocked: false });
  assert.ok((await list()).find(m => m.text.includes('Cursor')).superseded);
  await api('restore', { name: backup.name, confirm: true });
  await tool({ action: 'save', text: '默认编辑器是 Zed' });
  assert.ok((await list()).find(m => m.text.includes('Cursor')).superseded);
  await tool({ action: 'save', text: '默认编辑器是 Zed' });
  assert.equal((await list()).find(m => m.text.includes('Zed')).blocked, false);
});

test('explicit correction enforces scope, supports recovery and respects a manual block', async t => {
  const { b, api, tool, list, restart } = await fixture(t);
  await tool({ action: 'save', text: '蓝星的交付地点在一号楼。' });
  const old = (await list())[0];
  const fix = { action: 'correct', id: old.id.slice(0, 8), text: '蓝星的交付地点在五号楼。' };
  await assert.rejects(tool(fix, b), { code: 'not-found' });
  await assert.rejects(tool({ ...fix, scope: 'global' }), /scope/);
  await assert.rejects(tool({ ...fix, text: '' }), /non-empty/);
  await tool(fix);
  await restart();
  const replacement = (await list()).find(m => m.text === fix.text);
  assert.equal(replacement.scope, 'project');
  assert.equal((await list()).find(m => m.id === old.id).superseded, true);
  await api('flags', { id: old.id, blocked: false });
  assert.equal((await list()).find(m => m.id === replacement.id).blocked, true);
  await api('flags', { id: replacement.id, blocked: true });
  await assert.rejects(tool(fix), /blocked/);
  assert.equal((await list()).find(m => m.id === old.id).blocked, false);
});

test('a reverted preference becomes active again and numeric differences are not merged', async t => {
  const { tool, user, list } = await fixture(t);
  await user('项目默认主题是深色');
  await user('服务端口是 3000');
  await user('服务端口从 3000 改为 8080。');
  assert.ok((await list()).find(m => m.text.includes('是 3000')).superseded);
  await user('我喜欢深色主题');
  await user('我现在更喜欢浅色主题');
  assert.ok((await list()).find(m => m.text.includes('我喜欢深色')).superseded);
  assert.equal((await list()).find(m => m.text.includes('项目默认主题')).blocked, false);
  await user('我喜欢深色主题');
  assert.ok((await list()).find(m => m.text.includes('浅色')).superseded);
  assert.equal((await list()).find(m => m.text.includes('我喜欢深色')).blocked, false);
  for (const n of [120, 150]) await tool({ action: 'save', text: '会议厅的设备采购预算为 ' + n + ' 万元，分为两批执行。' });
  assert.equal((await list()).filter(m => m.text.includes('采购预算')).length, 2);
});

test('incidental overlap does not inject a memory or a previous topic into an unrelated turn', async t => {
  const { api, tool } = await fixture(t);
  await tool({ action: 'save', text: '现场工程师负责校对所有展厅设备。' });
  await tool({ action: 'save', text: '把这份月报放进资料库保存。' });
  for (const recallMode of ['legacy', 'hybrid']) {
    await api('config', { patch: { recallMode } });
    for (const query of ['谁负责承办夏季奥运会？', '把这本小说翻译成西班牙语。', '中午想吃什么？']) {
      const { rows } = await api('recall', { query, context: '资料库月报怎么保存？', applyGates: true });
      assert.deepEqual(rows, []);
    }
  }
});
