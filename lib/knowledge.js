// Derived views, never additional searchable memories. Rebuild from visible
// sources so a restore, correction or block is effective on the next read.
const CONTINUE = /^(?:(?:那就|请|帮我|麻烦你|我们|那你|你)?(?:继续|接着|接续|恢复|接上)(?:做|弄|吧|往下|上次|之前|昨天|刚才|这个|该|当前|的|工作|任务|项目|进度|开发|实现|下一步)*|(?:上次|之前|昨天|现在|目前)(?:做到哪[里儿]?了?|进度如何|做了什么|进展如何)|(?:这个项目)?下一步(?:做什么|怎么做|呢)?|(?:please )?(?:continue|resume|carry on|pick up where we left off|what.s next|where did we leave off))$/i;
export function isContinuation(query) {
  return CONTINUE.test(query.trim().replace(/[。？！.!?~～\s]+$/, ''));
}

const PREFERENCE = /(?:我(?:更|一直)?(?:喜欢|习惯|希望|偏好)|以后(?:都|请|用|写)|默认(?:用|使用|采用)|长期偏好|回复语言|\b(?:i prefer|always use|my preference)\b)/i;
const RULE = /(?:必须|禁止|不得|约定|验收标准|技术栈|决定采用|统一使用|\b(?:must|never|requirement|decided to)\b)/i;
const NEXT = /下一步|接下来|待办|待完成|还需|尚需|后续需要|明天继续|\b(?:next step|todo|remaining|next:)\b/i;
const BLOCK = /阻塞|卡在|尚未|仍未|未完成|未验证|未通过|失败|报错|受阻|\b(?:blocked|failed|pending|unverified)\b/i;
const DONE = /已(?:经)?(?:实现|通过|完成|修复|发布|合并|解决|提交|部署|验证|取消|放弃|上线)|测试通过|修复了|完成了|\b(?:completed|fixed|verified|passed|shipped|cancelled|done)\b/i;
const UNCERTAIN = /[?？]|假如|如果|假设|举例|例如|是否|临时|这次先|仅本次|可能会|(?:吗|呢)[。！]?$|\b(?:if|maybe|suppose|example)\b/i;
const LABELS = { preference: '偏好', rule: '约定', fact: '事实', done: '进展', blocker: '待核实', next: '下一步', context: '背景' };
const MAX_SESSIONS = 12;

// Reuse the search tokenizer and the existing tags. Filter generic status
// words so unrelated tasks don't become connected just because both finished.
const GENERIC = new Set(('用户 助手 记忆 已经 已完 完成 已通 报告 下一 一步 下一步 必须 需要 未完 项目 工作 使用 之前 现在 这个 处理 任务 继续 进行 相关 完成了 支持 尚未 还需 先把 要求 希望 结果 情况 信息 记录 重新 目前 测试 验证 之后 确认 还有 可以 不要 隐藏 已隐 密码 密钥 令牌 ' +
  'user assistant note project next step done completed task test must should').split(' '));
const words = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;

export function integrationKeywords(text, tags, tokenize) {
  const clean = text.replace(/(?:用户|助手)：|\[[^\]\n]*已隐藏\]/g, ' ').toLowerCase();
  const counts = new Map();
  const add = (word, weight) => {
    if (word.length < 2 || word.length > 24 || GENERIC.has(word) || /^\d+$/.test(word)) return;
    counts.set(word, (counts.get(word) ?? 0) + weight);
  };
  const tokens = new Set(tokenize(clean));
  // Keep the fallback deterministic on runtimes without Chinese segmentation.
  if (words) {
    let previous = '';
    for (const { segment, isWordLike } of words.segment(clean)) {
      if (isWordLike && (tokens.has(segment) || (segment.length > 2 && /\p{Script=Han}/u.test(segment)))) add(segment, 2);
      // Some ICU dictionaries split technical terms such as 幂等 into
      // individual characters. Recover the original tokenizer's bigrams.
      const single = isWordLike && /^\p{Script=Han}$/u.test(segment) ? segment : '';
      if (previous && single && tokens.has(previous + single)) add(previous + single, 1);
      previous = single;
    }
  }
  for (const token of tokens) {
    if (!words || /[a-z]/.test(token)) add(token, 1);
  }
  for (const tag of tags) {
    // Auto tags can be partial CJK bigrams. Keep complete words and custom
    // labels for matching, without copying the tags to the model request.
    if (!words || counts.has(tag) || !clean.includes(tag) || /[a-z]/.test(tag)) add(tag, 3);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([term]) => term);
}

// Rank evidence by shared terms inside this scope only. The row order is
// preserved on ties, including when a short continuation has no keywords.
export function keywordPriority(rows, focus) {
  const terms = new Set(focus);
  const frequencies = new Map();
  for (const row of rows) {
    for (const word of row.keywords ?? []) {
      if (terms.has(word)) frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
    }
  }
  const scores = new Map();
  for (const row of rows) {
    let score = 0;
    for (const word of row.keywords ?? []) {
      if (terms.has(word)) score += Math.min(word.length, 8) / frequencies.get(word);
    }
    scores.set(row.id, score);
  }
  return scores;
}

export function sharedKeywords(rows) {
  const sessions = new Map();
  for (const row of rows) {
    if (!row.session) continue;
    for (const word of row.keywords ?? []) {
      if (!row.text.toLowerCase().includes(word)) continue;
      if (!sessions.has(word)) sessions.set(word, new Set());
      sessions.get(word).add(row.session);
    }
  }
  return [...sessions].filter(([, ids]) => ids.size > 1)
    .sort((a, b) => b[1].size - a[1].size).slice(0, 6).map(([word]) => word);
}

export function isProgress(text) {
  return text.length >= 8 && !UNCERTAIN.test(text) && (NEXT.test(text) || DONE.test(text) || BLOCK.test(text));
}

function clip(value, n) {
  return value.length > n ? value.slice(0, n - 1) + '…' : value;
}

function clauses(row) {
  const parts = row.role === 'episode' ? row.text.split('\n助手：', 2) : [row.text];
  const result = [];
  for (const [i, part] of parts.entries()) {
    const assistant = row.role === 'assistant' || i === 1;
    const body = part.replace(/^(用户|助手)：/, '');
    for (const raw of body.split(/[\n；;]|(?<=[。！？!?])|(?<=[.])\s+|[，,](?=\s*(?:下一步|接下来|待办|尚未|仍未|还需|next\b))/i)) {
      const text = raw.trim().replace(/^[-*•]\s*/, '');
      if (text.length < 3 || UNCERTAIN.test(text) || isContinuation(text)) continue;
      let kind;
      if (!assistant && row.fact && i === 0) kind = 'fact';
      else if (!assistant && PREFERENCE.test(text)) kind = 'preference';
      else if (!assistant && RULE.test(text)) kind = 'rule';
      else if (NEXT.test(text)) kind = 'next';
      else if (BLOCK.test(text)) kind = 'blocker';
      else if (DONE.test(text)) kind = 'done';
      else if (row.note || !assistant) kind = 'context';
      if (kind) result.push({ kind, field: row.fact, text: clip(text, 180), assistant, refs: [row.id], date: row.date });
    }
  }
  return result;
}

// Match only an explicit repeated task name. Unrelated outstanding work
// belongs in its session history, never silently marked as completed.
function taskName(item) {
  return item.text.toLowerCase().replace(/^(?:下一步|接下来|待办|还需|尚未|未完成|已完成|已经完成|完成了|已解决|已取消|待完成|next step|todo|completed|done)\s*[：:]?\s*/i, '')
    .replace(/(?:已完成|已解决|已取消|已通过|已修复|已验证|未通过|未完成|失败|通过|completed|done)[。.!！]?$/i, '')
    .replace(/[\s，,。.!！:：]/g, '');
}

function mergeClaims(claims) {
  const entries = new Map();
  const closed = new Set();
  for (const claim of claims) {
    const task = taskName(claim);
    if (task.length >= 2 && claim.kind === 'done') closed.add(task);
    if (['next', 'blocker'].includes(claim.kind) && closed.has(task)) continue;
    const key = [claim.kind, claim.assistant, claim.text.toLowerCase().replace(/[。！!\s]+$/g, '')].join('|');
    const old = entries.get(key);
    if (!old) entries.set(key, { ...claim, refs: [...claim.refs] });
    else if (old.refs.length < 4 && !old.refs.includes(claim.refs[0])) old.refs.push(claim.refs[0]);
  }
  return [...entries.values()];
}

export function sessionGroups(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.session || row;
    if (!groups.has(key)) {
      if (groups.size === MAX_SESSIONS) continue;
      groups.set(key, []);
    }
    const group = groups.get(key);
    if (group.length < 8) group.push(row);
  }
  return [...groups.values()];
}

export function scopeView(rows, global, generated = [], focus = []) {
  const extracted = new Map(rows.map(row => [row, clauses(row)]));
  const claims = mergeClaims(rows.flatMap(row => extracted.get(row)));
  // A matching rule may already be present in the ordinary search hits.
  // Keep the durable slots stable so re-ranking tasks cannot evict another
  // project constraint in favor of a rule that is about to be deduplicated.
  const durable = claims.filter(i => ['fact', 'preference', 'rule'].includes(i.kind));
  if (focus.length && !global) {
    // Resolve completed tasks in chronological order before ranking.
    const scores = keywordPriority(rows, focus);
    const score = item => Math.max(...item.refs.map(id => scores.get(id) ?? 0));
    claims.sort((a, b) => score(b) - score(a));
    generated = [...generated].sort((a, b) => score(b) - score(a));
  }
  const groups = sessionGroups(rows);
  const sessions = groups.map(group => {
    const items = mergeClaims(group.flatMap(row => extracted.get(row)));
    const focus = items.find(i => i.kind === 'context') ?? items[0];
    const choose = kind => items.find(i => i.kind === kind);
    const selected = new Set([focus, choose('done'), choose('blocker'), choose('next')].filter(Boolean));
    return { date: group[0].date, items: [...selected].slice(0, 4), ids: group.map(row => row.id) };
  }).filter(session => session.items.length);
  const project = [];
  if (!global) {
    for (const kind of ['next', 'blocker', 'done']) {
      const match = claims.find(item => item.kind === kind);
      if (match) project.push(match);
    }
    project.push(...durable.slice(0, 4));
    const background = claims.find(i => i.kind === 'context' && rows.some(r => r.id === i.refs[0] && r.note));
    if (background) project.push(background);
  }
  return { durable: durable.slice(0, 8), project, sessions, generated };
}

function claimLabel(item) {
  const label = LABELS[item.kind] ?? '摘要';
  const origin = item.model ? '模型整理·' : item.assistant ? '助手报告·' : '';
  return origin + label;
}

export function formatClaim(item, size = 120) {
  return '[' + claimLabel(item) + ' ' + item.date + '] ' + clip(item.text, size) + ' ' + item.refs.map(id => '#' + id).join(' ');
}

// Share only consecutive, identical headers. Each claim keeps its original
// attribution and text. The sidebar still has one full reference per line.
function compactClaims(entries, size, reference) {
  const lines = [];
  let lastDate, lastScope, lastSource;
  for (const { label, item } of entries) {
    const refs = item.refs.map(id => '#' + reference(id)).join(' ');
    const dateChanged = item.date !== lastDate;
    const scopeChanged = dateChanged || label !== lastScope;
    const prefix = (dateChanged ? item.date + ' ' : '') + (scopeChanged ? label + ' ' : '');
    const source = scopeChanged || refs !== lastSource ? refs + ' ' : '';
    lines.push(prefix + source + claimLabel(item) + '：' + clip(item.text, size));
    lastDate = item.date;
    lastScope = label;
    lastSource = refs;
  }
  return lines;
}

export function overviewLines(global, local, { resume = false, detail = false, reference, covered } = {}) {
  const selected = [];
  const seen = new Set();
  const append = (label, entries, limit) => {
    let count = 0;
    for (const item of entries) {
      if (count >= limit) break;
      const key = item.text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      if (!item.refs.some(id => covered?.has(id))) selected.push({ label, item });
      count++;
    }
  };
  if (resume && local) {
    const latest = local.sessions[0];
    if (latest) append('上次工作', latest.items, 4);
  }
  const overridden = new Set(local?.durable.map(i => i.field).filter(Boolean));
  append('全局', global.generated, detail ? 4 : 1);
  append('全局', global.durable.filter(i => !overridden.has(i.field)), detail ? 8 : 2);
  if (local) {
    append('项目', local.generated, detail ? 5 : 2);
    append('项目', local.project, detail ? 8 : 5);
  }
  if (detail) {
    const history = (local ?? global).sessions;
    for (const [index, session] of history.entries()) append('历史 ' + (index + 1), session.items, 3);
  }
  const size = detail ? 180 : 105;
  if (reference) return compactClaims(selected, size, reference);
  return selected.map(({ label, item }) => label + ' ' + formatClaim(item, size));
}
