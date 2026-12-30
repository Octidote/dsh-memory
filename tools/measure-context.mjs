// Offline A/B fixture. Emit only synthetic plugin inputs, never live user data.
// Point DSH_MEMORY_HOST at the version under test and pipe the JSON to a tokenizer.
import { join, dirname } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { callApi, closeStore, installedHost, loadApply, makeCtx, makeTempHome, removeHome, runPreStep } from '../tests/helper.mjs';

const home = await makeTempHome('dsh-context-');
process.env.DSH_HOME = home;
const ctx = makeCtx();
const out = {};
try {
  const cwd = join(home, 'ledger');
  const other = join(home, 'other');
  const dir = join(home, 'storages', 'dsh-memory');
  for (const path of [cwd, other, dir]) await mkdir(path, { recursive: true });
  const today = new Date();
  today.setUTCHours(0, 0, 30, 0); // Identical source timestamps across same-day A/B runs.
  const rows = [
    ['我喜欢简洁的中文回复。', ['中文', '简洁'], null],
    ['默认编辑器是 VSCode', ['编辑器', 'vscode'], null],
    ['退款接口必须支持重复请求，使用 request_id 检查幂等性。', ['退款接口', '幂等性', 'billing']],
    ['服务端口是 8088', ['服务', '端口']],
    ['验收标准必须覆盖 Windows 离线导出。', ['验收', 'windows']],
    ['项目技术栈为 TypeScript 和 SQLite，运行时使用 Node.js 24。', ['typescript', 'sqlite']],
    ['用户：检查退款流程和对账任务。\n助手：已完成退款接口的单元测试。尚未验证断网重试。下一步补退款接口的集成测试。', ['退款', '单元测试']],
    ['其他仓库的私有记录禁止跨项目出现。', [], other],
  ].map(([text, tags, path = cwd], i) => {
    const date = new Date(+today - (10 - i) * 1000).toISOString();
    return { text, tags, id: ('e5a8cbe' + i + 'b0d12ed' + i), createdAt: date, updatedAt: date,
      kind: i === 6 ? 'episode' : 'note', role: i === 6 ? 'episode' : undefined,
      source: { cwd: path ?? undefined, sessionId: 'work' + i } };
  });
  await writeFile(join(dir, 'memories.json'), JSON.stringify({ version: 1, memories: rows }));
  await writeFile(join(dir, 'config.json'), JSON.stringify({ capture: false, recallMode: 'hybrid' }));
  ctx.systemPrompt.section = section => { out.system = section.text; return () => {}; };
  const apply = await loadApply();
  apply(ctx);
  const tool = ctx.tools.get('memory');
  const { name, description, parameters } = tool;
  out.schema = JSON.stringify({ name, description, parameters });
  const agent = id => ({ session: { id, header: { cwd } } });
  const user = (text, id = 'question') => ({ id, role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] });
  const ask = async (query, session, history = []) => {
    const result = await runPreStep(ctx, { agent: agent(session), step: 1, messages: [...history, user(query)] });
    const added = result.messages.filter(msg => msg.source.kind === 'plugin:dsh-memory' && !history.includes(msg));
    out[session] = added.map(msg => msg.content[0].text).join('\n');
    return result.messages;
  };
  await ask('你好', 'first');
  await ask('继续上次', 'resume');
  await ask('退款接口的幂等性使用哪个字段？', 'specific');
  const history = await ask('继续上次', 'repeat');
  history.push({ id: 'reply', role: 'assistant', source: { kind: 'model' }, content: [{ type: 'text', text: '好。' }] });
  await ask('继续上次', 'repeat', history);
  await callApi(ctx, 'config', { patch: { layered: false } });
  await ask('南极的企鹅喜欢吃什么？', 'unrelated');
  await ask('退款接口的幂等性使用哪个字段？', 'lookup');
  await callApi(ctx, 'flags', { id: rows[0].id, pinned: true });
  await ask('你好', 'pinned');
  const execute = args => tool.execute(args, { agent: agent('tools') });
  out.search = await execute({ action: 'search', query: '退款接口' });
  out.overview = await execute({ action: 'overview' });
  out.read = await execute({ action: 'read', id: rows[6].id });
  const { modelBatch, synthesize } = await import(pathToFileURL(join(dirname(installedHost()), 'consolidation.js')));
  const batch = modelBatch(rows.slice(2, 7).reverse().map(row => ({
    ...row, date: row.createdAt.slice(0, 10), role: row.role ?? 'note', session: row.source.sessionId,
  })), false);
  const llm = { async prepareCall(config) {
    return { config, async *stream({ system, messages }) {
      out.background = system + '\n' + messages[0].content[0].text;
      yield { type: 'text-delta', index: 0, text: '[]' };
      yield { type: 'finish', reason: { kind: 'stop' } };
    } };
  } };
  await synthesize(llm, {}, batch, new AbortController().signal, value => value);
  process.stdout.write(JSON.stringify(out));
} finally {
  await closeStore(ctx);
  await removeHome(home);
}
