// 承诺到期（Promise Due）—— 读取承诺卡，提醒久未结的承诺/决定
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-promise-due';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const CARDS_FILE = path.join(DSH_DIR, 'promise-cards.json');
const CFG_FILE = path.join(DSH_DIR, 'promise-due.json');

let cfg = { thresholdDays: 3 };
function loadCfg() {
  try {
    const raw = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8'));
    if (raw && typeof raw === 'object' && Number.isFinite(Number(raw.thresholdDays))) cfg.thresholdDays = Number(raw.thresholdDays);
  } catch { /* ignore */ }
  return cfg;
}
function saveCfg() {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(CFG_FILE, JSON.stringify(cfg)); } catch { /* ignore */ }
}
function loadCards() {
  try {
    const raw = JSON.parse(fs.readFileSync(CARDS_FILE, 'utf8'));
    if (Array.isArray(raw)) return raw;
  } catch { /* ignore */ }
  return [];
}
function ageDays(at, now = Date.now()) {
  const ms = now - Number(at || 0);
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return Math.floor(ms / 86400000);
}
function dueList() {
  const th = Number(loadCfg().thresholdDays) || 3;
  const now = Date.now();
  const open = loadCards().filter(c => c && !c.done);
  const due = open.filter(c => ageDays(c.at, now) >= th);
  return { th, open, due };
}

function stripInfo(zh) {
  const { due, open } = dueList();
  if (!open.length) return { text: zh ? '承诺到期 · 全部已结' : 'Promise · all done', tone: 'good' };
  if (!due.length) return { text: zh ? `承诺到期 · ${open.length}未结未到` : `Promise · ${open.length} open`, tone: 'info' };
  return { text: zh ? `⏰ ${due.length} 张已到期未结` : `⏰ ${due.length} due & open`, tone: 'warn' };
}

function panelData(zh) {
  const { th, open, due } = dueList();
  const toItem = c => ({
    label: c.text.slice(0, 50),
    subtitle: zh ? `已过 ${ageDays(c.at)} 天 · ${c.kind === 'decision' ? '决定' : '承诺'}` : `${ageDays(c.at)}d · ${c.kind}`,
    tone: ageDays(c.at) >= th ? 'warn' : 'info',
  });
  const dueItems = due.slice(0, 8).map(toItem);
  const otherItems = open.filter(c => !due.includes(c)).slice(0, 8).map(toItem);
  return {
    thText: zh ? `${th} 天` : `${th} days`,
    openText: String(open.length),
    dueText: String(due.length),
    dueItems: dueItems.length ? dueItems : [{ label: zh ? '没有到期未结的承诺 ✓' : 'Nothing due ✓', tone: 'good' }],
    otherItems: otherItems.length ? otherItems : [{ label: zh ? '没有其他未结项' : 'No other open items', tone: 'muted' }],
    hasDue: due.length > 0, dueTone: due.length > 0 ? 'warn' : 'good',
    options: [
      { label: zh ? '1 天后算到期' : 'Due after 1d', value: '1' },
      { label: zh ? '3 天后算到期' : 'Due after 3d', value: '3' },
      { label: zh ? '7 天后算到期' : 'Due after 7d', value: '7' },
    ],
    selected: String(th),
    reminderText: due.length
      ? (zh ? `⏰ 以下承诺/决定还没结，记得核对：\n` + due.map(c => `- ${c.kind === 'decision' ? '决定' : '承诺'}：${c.text}`).join('\n') : '')
      : '',
    hintText: zh
      ? '读取「决定/承诺卡」的数据（$DSH_HOME/dsh-go/promise-cards.json）；未装承诺卡插件时列表为空。到期天数可选 1/3/7。只读。'
      : 'Reads promise-cards.json; empty if the Promise Cards plugin is not installed. Read-only.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('promise-due-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'reminder', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 120_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('promise-due', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '承诺到期' : 'Promise Due',
          children: [
            { type: 'metric', label: zh ? '到期未结' : 'Due & open', value: { $: 'data.dueText' }, tone: { $: 'data.dueTone' }, caption: { $: 'data.thText' } },
            { type: 'keyValue', items: [
              { label: zh ? '全部未结' : 'All open', value: { $: 'data.openText' } },
              { label: zh ? '到期阈值' : 'Threshold', value: { $: 'data.thText' } },
            ] },
            { type: 'list', title: zh ? '已到期' : 'Due', items: { $: 'data.dueItems' } },
            { type: 'list', title: zh ? '其他未结' : 'Other open', items: { $: 'data.otherItems' } },
            { type: 'options', id: 'pick-th', options: { $: 'data.options' }, selected: { $: 'data.selected' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制提醒' : 'Copy reminder', action: 'copy-reminder', icon: 'copy', style: 'primary' },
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
        'pick-th': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const v = Number(event?.value);
          if (Number.isFinite(v) && v > 0) { loadCfg(); cfg.thresholdDays = v; saveCfg(); }
          return { toast: zh ? `阈值设为 ${v} 天` : `Threshold ${v}d`, type: 'refresh', id: 'promise-due' };
        },
        'copy-reminder': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const { due } = dueList();
          if (!due.length) return { toast: zh ? '没有到期未结项' : 'Nothing due' };
          const text = `⏰ 以下承诺/决定还没结，记得核对：\n` + due.map(c => `- ${c.kind === 'decision' ? '决定' : '承诺'}：${c.text}`).join('\n');
          return { copy: text, toast: zh ? `已复制 ${due.length} 条提醒` : 'Copied' };
        },
      },
    });
  });
}

export function activate() { loadCfg(); }
export function deactivate() {}
