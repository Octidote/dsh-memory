// Alternate recent and stale facts, and test precise and incidental matches
// against old conversations. Run the same fixtures against both host versions.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { callApi, closeStore, makeTempHome, openStore, removeHome } from '../tests/helper.mjs';

const fixtures = [
  [230, '南港展馆周日需要提前预约，志愿者从西门入场。', '南港展馆从哪个门进去？', '南港展馆周日需要预约吗？'],
  [400, '雪松号无人船使用白色防水接头，电池盒在船尾。', '雪松号无人船的电池盒在哪？', '无人船用什么接头？'],
  [140, 'The Aurora telemetry pipeline writes to InfluxDB over HTTPS.', 'Where does Aurora write telemetry?', 'Which pipeline uses InfluxDB?'],
  [100, '古籍修复室的借阅登记表归档在蓝色书柜第二层。', '借阅登记表归档在哪里？', '古籍修复室用哪个书柜？'],
  [260, '白鹭岛观鸟路线的集合时间是清晨五点，领队叫小周。', '白鹭岛观鸟几点集合？', '白鹭岛的领队是谁？'],
  [120, '展览视频的母版保存在 /media/masters，分辨率为 4K。', '展览视频的母版在哪里？', '视频母版的分辨率是多少？'],
  [60, '旧仓库的雨棚换成了透明玻璃，入口处有四级台阶。', '旧仓库用什么雨棚？', '仓库入口有几级台阶？'],
  [45, '河畔读书会每月第二周举办，主持人是阿秋。', '读书会的主持人是谁？', '河畔读书会多久一次？'],
  [2, '橙子工作室的收件地址是天星路八号。', '橙子工作室的收件地址是什么？'],
  [310, '橙子工作室的收件地址是新海路三号。'],
  [8, '打印机彩色墨盒放在靠窗的文件柜里。', '打印机彩色墨盒放在哪？'],
  [105, '打印机彩色墨盒放在储物间最里面的架子上。'],
  [1, 'Aurora dashboard runs on port 8732.', 'Which port does Aurora dashboard use?'],
  [320, 'Aurora dashboard runs on port 8000.'],
  [16, '周二的训练地点是西区室内球场。', '周二的训练地点在哪里？'],
  [300, '周二的训练地点是东区体育馆。'],
];
const unrelated = [
  '音乐节是否需要提前排队？', '什么时候能看到流星雨？', '降噪耳机用什么电池？',
  '怎么修复手机屏幕？', '哪里买玻璃杯？', '如何清洗白色球鞋？',
  'Which airlines serve hot meals?', 'How to write a poem?', '谁是世界杯的冠军？', '图书馆周日开门吗？',
];
const home = await makeTempHome('dsh-age-');
process.env.DSH_HOME = home;
const dir = join(home, 'storages', 'dsh-memory');
let ctx;
try {
  const memories = fixtures.map(([days, text], i) => {
    const date = new Date(Date.now() - days * 86400000).toISOString();
    return { id: 'sample-' + i, text, kind: 'dialogue', role: 'user', updatedAt: date, createdAt: date, importance: 0.4 };
  });
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'memories.json'), JSON.stringify({ version: 1, memories }));
  ctx = await openStore();
  const cases = fixtures.flatMap(([, , ...questions], i) => questions.map(query => ({ query, id: memories[i].id })));
  for (const mode of ['legacy', 'hybrid']) {
    await callApi(ctx, 'config', { patch: { recallMode: mode } });
    let top1 = 0, top2 = 0, falsePositives = 0;
    for (const { query, id } of [...cases, ...unrelated.map(query => ({ query }))]) {
      const { rows } = await callApi(ctx, 'recall', { query, applyGates: true });
      if (!id) falsePositives += Number(rows.length > 0);
      else {
        top1 += Number(rows[0]?.id === id);
        top2 += Number(rows.slice(0, 2).some(row => row.id === id));
      }
      if (process.argv.includes('--details') && rows[0]?.id !== id) console.log(mode, query, rows[0]?.text ?? 'miss');
    }
    console.log(JSON.stringify({ mode, positives: cases.length, top1, top2, negatives: unrelated.length, falsePositives }));
  }
} finally {
  if (ctx) await closeStore(ctx);
  await removeHome(home);
}
