// Local end-to-end timing, including the recall API, without real user data.
// DSH_MEMORY_HOST can point to another checkout for a like-for-like comparison.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { callApi, closeStore, makeTempHome, openStore, removeHome } from '../tests/helper.mjs';

const home = await makeTempHome('dsh-recall-perf-');
process.env.DSH_HOME = home;
const storage = join(home, 'storages', 'dsh-memory');
const memories = Array.from({ length: 2500 }, (_, i) => ({
  id: 'note-' + i, projectKey: null, createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z', tags: ['workspace' + i],
  text: ['交互面板的默认主题是深色', '开发环境需要本地服务和单元测试', '每周三下午安排验收会议',
    '导出报告保存在共享文件夹', '原画使用水彩风格', '交付清单由项目负责人审核',
    '请保留运行日志', '接口响应格式使用简短字段'][i % 8] + '。编号 workspace' + i,
}));
const queries = ['workspace1271', '明天去哪里爬山？', '原画风格是什么？', '默认主题是什么？',
  'workspace938 的开发环境', '导出报告保存在哪个文件夹？', '会议如何安排？', '谁是项目负责人？'];
let ctx;
try {
  await mkdir(storage, { recursive: true });
  await writeFile(join(storage, 'memories.json'), JSON.stringify({ version: 1, memories }));
  ctx = await openStore();
  assert.equal((await callApi(ctx, 'list')).total, memories.length);
  for (const recallMode of ['legacy', 'hybrid']) {
    await callApi(ctx, 'config', { patch: { recallMode } });
    const times = [];
    for (let i = -32; i < 240; i++) {
      const query = queries[(i + 32) % queries.length];
      const start = performance.now();
      const result = await callApi(ctx, 'recall', { query, applyGates: true });
      if (i >= 0) times.push(performance.now() - start);
      assert.equal(result.mode, recallMode);
    }
    times.sort((a, b) => a - b);
    const ms = p => Number(times[Math.ceil(times.length * p) - 1].toFixed(3));
    console.log(JSON.stringify({ recallMode, size: memories.length, queries: times.length, medianMs: ms(0.5), p95Ms: ms(0.95) }));
  }
} finally {
  if (ctx) await closeStore(ctx);
  await removeHome(home);
}
