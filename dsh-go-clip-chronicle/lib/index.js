// 剪贴板编年（Clip Chronicle）—— 一键把剪贴板存入本机历史（最多 20 条）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-clip-chronicle';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'clip-chronicle.json');
const MAX = 20;

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (Array.isArray(raw)) return raw;
  } catch { /* ignore */ }
  return [];
}
function save(list) {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(list.slice(-MAX))); } catch { /* ignore */ }
}

function addClip(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  const list = load();
  const item = { at: Date.now(), text: t.length > 500 ? t.slice(0, 499) + '…' : t };
  list.push(item);
  save(list);
  return item;
}

function stripInfo(zh) {
  const n = load().length;
  return { text: zh ? `剪贴板编年 ${n} 条` : `Clip history ${n}`, tone: 'info' };
}

function panelData(zh) {
  const list = load().slice().reverse();
  const items = list.slice(0, 12).map(x => ({
    label: x.text.slice(0, 44).replace(/\s+/g, ' '),
    subtitle: new Date(x.at).toLocaleString(zh ? 'zh-CN' : 'en-US'),
    tone: 'info',
  }));
  if (!items.length) items.push({ label: zh ? '还没有记录：点输入框上方胶囊「存剪贴板」' : 'No clips yet: tap "Save clip" above input', tone: 'muted' });
  return {
    countText: String(list.length),
    items,
    hintText: zh
      ? '只在你点「存剪贴板」时读取一次剪贴板并存入本机（最长 500 字，保留最近 20 条）；不上传、不自动监听剪贴板。'
      : 'Reads the clipboard only when you tap "Save clip"; kept locally (max 20, 500 chars each).',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.on('save-clip', (scope, event) => {
      const zh = !String(event?.locale || 'zh').startsWith('en');
      const t = String(scope?.clipboard || '').trim();
      if (!t) return { toast: zh ? '剪贴板里没有文字' : 'Clipboard is empty' };
      const item = addClip(t);
      return { toast: (zh ? `已存 ${item.text.slice(0, 14)}…` : 'Saved clip').slice(0, 40), type: 'refresh', id: 'clip-chronicle' };
    });

    ctx.dshGo.strip('clip-chronicle-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'copy', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 120_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('clip-chronicle', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '剪贴板编年' : 'Clip Chronicle',
          children: [
            { type: 'metric', label: zh ? '已存条数' : 'Saved clips', value: { $: 'data.countText' } },
            { type: 'list', title: zh ? '最近记录' : 'Recent clips', items: { $: 'data.items' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制最新一条' : 'Copy latest', action: 'copy-latest', icon: 'copy', style: 'primary' },
              { label: zh ? '清空' : 'Clear', action: 'clear', icon: 'clear' },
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
        'copy-latest': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const list = load();
          if (!list.length) return { toast: zh ? '还没有记录' : 'No clips yet' };
          return { copy: list[list.length - 1].text, toast: zh ? '最新一条已复制' : 'Copied latest' };
        },
        clear: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          save([]);
          return { toast: zh ? '剪贴板历史已清空' : 'History cleared', type: 'refresh', id: 'clip-chronicle' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
