// 座位治理（Seat Cleaner）—— 读座位体检结果，生成可执行的治理清单
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-seat-cleaner';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const CACHE = path.join(DSH_DIR, 'seat-doctor-cache.json');

function loadCache() {
  try {
    const raw = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
    if (raw && typeof raw === 'object') return raw;
  } catch { /* ignore */ }
  return null;
}

function buildTodo(zh) {
  const c = loadCache();
  if (!c) return { lines: [], hasCache: false };
  const lines = [];
  const sc = Array.isArray(c.stripConflicts) ? c.stripConflicts : [];
  for (const x of sc) lines.push(zh
    ? `状态条冲突「${x.id}」：${(x.owners || []).join(' / ')} → 只保留一个插件，另一个隐藏状态条`
    : `Strip conflict "${x.id}": ${(x.owners || []).join(' / ')} → keep one`);
  const pc = Array.isArray(c.panelConflicts) ? c.panelConflicts : [];
  for (const x of pc) lines.push(zh
    ? `面板冲突「${x.id}」：${(x.owners || []).join(' / ')} → 保留常用那个，另一个改 panel id`
    : `Panel conflict "${x.id}": ${(x.owners || []).join(' / ')}`);
  const dr = Array.isArray(c.danglingRefs) ? c.danglingRefs : [];
  for (const x of dr) lines.push(zh
    ? `悬空引用「${x.id}」（${x.where || 'ui.json'}）→ 删掉这条引用或重装对应插件`
    : `Dangling ref "${x.id}" → remove it from ui.json or reinstall`);
  const dp = Array.isArray(c.dupPairs) ? c.dupPairs : [];
  for (const x of dp.slice(0, 10)) lines.push(zh
    ? `疑似重复：${x.a} ↔ ${x.b}（${x.keyword || '同关键词'}）→ 留一个，另一个停用`
    : `Likely duplicate: ${x.a} ↔ ${x.b}`);
  const hs = Array.isArray(c.hiddenStrips) ? c.hiddenStrips : [];
  for (const x of hs.slice(0, 8)) lines.push(zh
    ? `被隐藏的状态条：${x.pkg}/${x.id} → 想显示就改 ui.json 的 hide 列表`
    : `Hidden strip: ${x.pkg}/${x.id}`);
  return { lines, hasCache: true, score: c.score, at: c.at };
}

function stripInfo(zh) {
  const t = buildTodo(zh);
  if (!t.hasCache) return { text: zh ? '座位治理 · 先跑座位体检' : 'Cleaner · run seat doctor first', tone: 'info' };
  return {
    text: zh
      ? (t.lines.length ? `座位治理 ${t.lines.length} 项` : '座位治理 · 干净 ✓')
      : (t.lines.length ? `Cleaner ${t.lines.length} items` : 'Cleaner · clean ✓'),
    tone: t.lines.length === 0 ? 'good' : t.lines.length <= 3 ? 'warn' : 'bad',
  };
}

function panelData(zh) {
  const t = buildTodo(zh);
  const items = t.lines.slice(0, 12).map(x => ({ label: x.slice(0, 56), tone: 'warn' }));
  return {
    hasCache: t.hasCache,
    countText: t.hasCache ? String(t.lines.length) : '—',
    scoreText: t.hasCache && t.score != null ? String(t.score) : '—',
    atText: t.hasCache && t.at ? new Date(t.at).toLocaleString(zh ? 'zh-CN' : 'en-US') : '—',
    items: items.length ? items : [{ label: zh ? (t.hasCache ? '没有需要治理的项 ✓' : '未找到座位体检缓存：请先装 dsh-go-seat-doctor 并打开一次') : (t.hasCache ? 'Nothing to clean ✓' : 'No cache: install dsh-go-seat-doctor first'), tone: t.hasCache ? 'good' : 'muted' }],
    hintText: zh
      ? '只读取 $DSH_HOME/dsh-go/seat-doctor-cache.json，不改任何插件或 ui.json；治理动作由你手动照做。'
      : 'Reads seat-doctor-cache.json only; never edits plugins or ui.json.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('seat-cleaner-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'wrench', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 120_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('seat-cleaner', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '座位治理' : 'Seat Cleaner',
          children: [
            { type: 'metric', label: zh ? '待治理项' : 'Items to clean', value: { $: 'data.countText' }, caption: { $: 'data.atText' } },
            { type: 'keyValue', items: [
              { label: zh ? '座位体检分' : 'Seat score', value: { $: 'data.scoreText' } },
            ] },
            { type: 'list', title: zh ? '治理清单' : 'Cleanup checklist', items: { $: 'data.items' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制清单' : 'Copy checklist', action: 'copy-list', icon: 'copy', style: 'primary' },
            ] },
          ],
        };
      },
      data: (scope, emit, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        const push = () => { try { emit(panelData(zh)); } catch { /* ignore */ } };
        push();
        return () => {};
      },
      actions: {
        'copy-list': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const t = buildTodo(zh);
          if (!t.hasCache) return { toast: zh ? '还没有座位体检数据' : 'No seat doctor data' };
          if (!t.lines.length) return { toast: zh ? '没有需要治理的项 ✓' : 'Nothing to clean ✓' };
          return { copy: t.lines.map((x, i) => `${i + 1}. ${x}`).join('\n'), toast: zh ? `已复制 ${t.lines.length} 条治理项` : 'Copied' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
