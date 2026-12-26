// 行动项提取（Action Extract）—— 长按 AI 回复，提取「要做的事」成待办清单
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-action-extract';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'action-extract.json');

const KEY_RE = /(记得|需要|要|明天|今天|下周|准备|检查|安排|提醒|别忘|务必|待办|应该|得先|todo)/i;

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (Array.isArray(raw)) return raw;
  } catch { /* ignore */ }
  return [];
}
function save(list) {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(list.slice(-200))); } catch { /* ignore */ }
}

function extract(text) {
  const parts = String(text || '').split(/[\n。；;！!？?]+/).map(s => s.trim()).filter(Boolean);
  const found = [];
  for (const p of parts) {
    if (p.length < 4 || p.length > 90) continue;
    if (!KEY_RE.test(p)) continue;
    if (found.includes(p)) continue;
    found.push(p);
    if (found.length >= 5) break;
  }
  return found;
}

function addItems(list) {
  const arr = load();
  const now = Date.now();
  for (const t of list) {
    arr.push({ id: 'a' + now.toString(36) + Math.floor(Math.random() * 1e4).toString(36), text: t, at: now, done: false });
  }
  save(arr);
}

function stripInfo(zh) {
  const open = load().filter(x => !x.done).length;
  return {
    text: zh ? (open ? `行动项 ${open} 条未完成` : '行动项 · 暂无未完成') : (open ? `${open} actions open` : 'Actions · none open'),
    tone: open ? 'warn' : 'good',
  };
}

function panelData(zh) {
  const arr = load();
  const open = arr.filter(x => !x.done).length;
  const items = arr.slice().reverse().slice(0, 12).map(x => ({
    label: (x.done ? '✅ ' : '⬜ ') + x.text.slice(0, 56),
    subtitle: new Date(x.at).toLocaleString(zh ? 'zh-CN' : 'en-US'),
    action: { id: 'toggle', args: { id: x.id } },
    tone: x.done ? 'good' : 'info',
  }));
  if (!items.length) items.push({ label: zh ? '还没有行动项：长按 AI 回复 →「提取行动项」' : 'No actions yet: long-press a reply', tone: 'muted' });
  return {
    openText: String(open),
    totalText: String(arr.length),
    items,
    hintText: zh
      ? '点一条可切换完成状态。提取按句子切分，含「记得/明天/需要/安排」等关键词的句子进入清单（最多 5 条）。仅存本机。'
      : 'Tap a row to toggle done. Sentences with action keywords are extracted (max 5) and stored locally.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.on('extract-actions', (scope, event) => {
      const zh = !String(event?.locale || 'zh').startsWith('en');
      const list = extract(scope?.message || '');
      if (!list.length) return { toast: zh ? '没找到明显的行动项' : 'No action items found' };
      addItems(list);
      return { toast: zh ? `提取到 ${list.length} 条行动项` : `Extracted ${list.length} actions`, type: 'refresh', id: 'action-extract' };
    });

    ctx.dshGo.strip('action-extract-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'todo', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 120_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('action-extract', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '行动项提取' : 'Action Extract',
          children: [
            { type: 'metric', label: zh ? '未完成' : 'Open', value: { $: 'data.openText' }, caption: { $: 'data.totalText' } },
            { type: 'list', title: zh ? '待办清单（点一条切换）' : 'Actions (tap to toggle)', items: { $: 'data.items' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '清除已完成' : 'Clear done', action: 'clear-done', icon: 'clear' },
              { label: zh ? '复制未完成' : 'Copy open', action: 'copy-open', icon: 'copy', style: 'primary' },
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
        toggle: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const arr = load();
          const it = arr.find(x => x.id === event?.args?.id);
          if (it) { it.done = !it.done; save(arr); }
          return { toast: zh ? '已切换' : 'Toggled', type: 'refresh', id: 'action-extract' };
        },
        'clear-done': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          save(load().filter(x => !x.done));
          return { toast: zh ? '已清除完成项' : 'Cleared done', type: 'refresh', id: 'action-extract' };
        },
        'copy-open': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const open = load().filter(x => !x.done);
          if (!open.length) return { toast: zh ? '没有未完成项' : 'No open items' };
          return { copy: open.map(x => `- [ ] ${x.text}`).join('\n'), toast: zh ? '已复制未完成项' : 'Copied' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
