// Additional topics kept separate from the original 70-query scorecard.
import { callApi, closeStore, makeTempHome, openStore, removeHome } from '../tests/helper.mjs';

const cases = [
  ['陶艺教室位于东楼三层，进门左转。', '陶艺教室在哪里？', '东楼几层可以做陶艺？'],
  ['陶艺课每周四晚上七点开始，要提前预约。', '陶艺课什么时候开始？', '陶艺课需要预约吗？'],
  ['音频素材目录放在 assets/sounds 下，使用无损文件。', '音频素材的目录在哪？', '音频素材保存的位置？'],
  ['音频采样率统一使用 48000 Hz，导出双声道。', '音频采样率怎么设置？', '导出声音是双声道吗？'],
  ['后端服务运行在 Ubuntu 服务器上，使用容器部署。', '后端的操作系统是什么？', '后端是怎么部署的？'],
  ['后端服务的访问日志保存在 /var/log/beacon 目录。', '访问日志存放在哪？', '后端服务怎么找日志？'],
  ['北岸工作室的财务报销由小夏负责。', '北岸工作室谁负责财务报销？', '报销应该找谁？'],
  ['北岸工作室每周五下午开一次美术评审会。', '美术评审会什么时候开？', '北岸工作室周五安排了什么？'],
  ['展台海报尺寸为 90 厘米乘 120 厘米，竖版。', '展台海报的尺寸是多少？', '海报要用竖版吗？'],
  ['展台海报的背景是青绿色，标题是白色。', '展台海报的背景是什么颜色？', '海报标题用什么颜色？'],
  ['Orbit project uses SQLite to store sensor measurements.', 'How does Orbit store measurements?', 'Which project uses SQLite?'],
  ['Orbit dashboard build failed due to a missing stylesheet.', 'Why did the Orbit build fail?', 'Which dashboard had a missing stylesheet?'],
];
const negatives = [
  '帮我把这句话译成日语。', '如何做一份意大利面？', '你觉得明天会下雨吗？', '给我推荐几部悬疑小说。',
  '谁负责世界杯的裁判安排？', '为什么飞机不能在雷雨中起飞？', '告诉我怎么换自行车轮胎。', '如何准备法语口语考试？',
  '杭州西湖在哪里？', '台风什么时候登陆？', '儿童书桌一般多高？', '请解释下光合作用的原理。',
  'How do I make bread?', 'What causes a solar eclipse?', 'What is the tallest mountain?', 'Where can I buy train tickets?',
  '这道菜适合几个人？', '给这段话换个说法。', '深海潜水要提前多久准备？', '规划一次青海自驾游。',
];
const home = await makeTempHome('dsh-extra-');
process.env.DSH_HOME = home;
let ctx;
try {
  ctx = await openStore();
  const tests = [];
  for (const [text, ...queries] of cases) {
    const { memory } = await callApi(ctx, 'add', { text });
    for (const query of queries) tests.push({ query, id: memory.id });
  }
  for (const mode of ['legacy', 'hybrid']) {
    await callApi(ctx, 'config', { patch: { recallMode: mode } });
    let top1 = 0, top2 = 0, falsePositives = 0;
    for (const { query, id } of [...tests, ...negatives.map(query => ({ query }))]) {
      const { rows } = await callApi(ctx, 'recall', { query, applyGates: true });
      if (!id) falsePositives += Number(rows.length > 0);
      else {
        top1 += Number(rows[0]?.id === id);
        top2 += Number(rows.slice(0, 2).some(row => row.id === id));
      }
      if (process.argv.includes('--details') && rows[0]?.id !== id) console.log(mode, query, rows[0]?.text ?? 'miss');
    }
    console.log(JSON.stringify({ mode, positives: tests.length, top1, top2, negatives: negatives.length, falsePositives }));
  }
} finally {
  if (ctx) await closeStore(ctx);
  await removeHome(home);
}
