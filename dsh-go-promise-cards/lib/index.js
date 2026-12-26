// 决定/承诺卡（Promise Cards）—— 把对话里的决定与承诺存成卡片，可回查
//
// 用法：长按 AI 回复 → 「存为决定卡 / 存为承诺卡」→ 摘要进卡片。
// 面板里按类型查看、点卡片切换完成状态、删除、一键复制全部（贴回对话让 AI 核对）。
// 全部本机存储 $DSH_HOME/dsh-go/promise-cards.json；不联网。

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-promise-cards';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'promise-cards.json');

let cards = [];   // { id, kind: 'decision'|'promise', text, sessionId?, at, done }

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (Array.isArray(raw)) cards = raw;
  } catch { cards = []; }
  if (!Array.isArray(cards)) cards = [];
}
function save() {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(cards)); } catch { /* ignore */ }
}

function trimText(t, max = 400) {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}
function addCard(kind, text, sessionId) {
  load();
  const t = trimText(text);
  if (!t) return null;
  const card = { id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), kind, text: t, sessionId: sessionId || '', at: Date.now(), done: false };
  cards.push(card);
  if (cards.length > 300) cards = cards.slice(-300);
  save();
  return card;
}

function stripInfo(zh) {
  load();
  const open = cards.filter(c => !c.done).length;
  const promiseOpen = cards.filter(c => !c.done && c.kind === 'promise').length;
  if (!cards.length) return { text: zh ? '承诺卡 · 空' : 'Cards · empty', tone: 'info' };
  const text = zh
    ? `📌 ${open} 张未结（承诺 ${promiseOpen}）`
    : `📌 ${open} open (${promiseOpen} promises)`;
  return { text: text.slice(0, 24), tone: promiseOpen > 0 ? 'warn' : 'good' };
}

function itemsOf(kind, zh) {
  return cards.filter(c => c.kind === kind).map(c => ({
    label: (c.done ? '✅ ' : '') + c.text.slice(0, 60),
    subtitle: new Date(c.at).toLocaleString(zh ? 'zh-CN' : 'en-US') + (c.done ? (zh ? ' · 已结' : ' · done') : (zh ? ' · 未结' : ' · open')),
    trailing: c.done ? (zh ? '已结' : 'done') : (zh ? '进行中' : 'open'),
    action: { id: c.done ? 'reopen' : 'done', args: { id: c.id } },
    tone: c.done ? 'good' : (c.kind === 'promise' ? 'warn' : 'info'),
  }));
}

function panelData(zh) {
  load();
  const decisions = itemsOf('decision', zh);
  const promises = itemsOf('promise', zh);
  return {
    countText: `${cards.filter(c => !c.done).length} / ${cards.length}`,
    decisionItems: decisions.length ? decisions : [{ label: zh ? '还没有决定卡：长按 AI 回复 →「存为决定卡」' : 'No decision cards yet', tone: 'muted' }],
    promiseItems: promises.length ? promises : [{ label: zh ? '还没有承诺卡：长按 AI 回复 →「存为承诺卡」' : 'No promise cards yet', tone: 'muted' }],
    hintText: zh
      ? '「决定卡」= 你拍板的结论；「承诺卡」= AI 答应要做的事。点卡片切换完成状态；「复制全部」后贴回对话，可让 AI 核对是否兑现或冲突。'
      : 'Decision = your final call; Promise = what the AI said it would do. Tap a card to toggle done; copy all and paste back for verification.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.on('save-decision', (scope, event) => {
      const zh = !String(event?.locale || 'zh').startsWith('en');
      const card = addCard('decision', scope?.message, scope?.sessionId);
      return card ? { toast: (zh ? '已存为决定卡：' : 'Decision saved: ') + card.text.slice(0, 18), type: 'refresh', id: 'promise-cards' }
                  : { toast: zh ? '这条消息没有正文' : 'No message body' };
    });
    ctx.dshGo.on('save-promise', (scope, event) => {
      const zh = !String(event?.locale || 'zh').startsWith('en');
      const card = addCard('promise', scope?.message, scope?.sessionId);
      return card ? { toast: (zh ? '已存为承诺卡：' : 'Promise saved: ') + card.text.slice(0, 18), type: 'refresh', id: 'promise-cards' }
                  : { toast: zh ? '这条消息没有正文' : 'No message body' };
    });

    ctx.dshGo.strip('promise-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'bookmark', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 30_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('promise-cards', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '决定/承诺卡' : 'Promise Cards',
          children: [
            { type: 'metric', label: zh ? '未结 / 总数' : 'Open / Total', value: { $: 'data.countText' } },
            { type: 'list', title: zh ? '决定卡' : 'Decisions', items: { $: 'data.decisionItems' } },
            { type: 'list', title: zh ? '承诺卡' : 'Promises', items: { $: 'data.promiseItems' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制全部' : 'Copy all', action: 'copy-all', icon: 'copy', style: 'primary' },
              { label: zh ? '清空已结' : 'Clear done', action: 'clear-done', icon: 'clear' },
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
        done: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          load();
          const c = cards.find(x => x.id === event?.args?.id);
          if (c) { c.done = true; save(); }
          return { toast: zh ? '已标记完成' : 'Marked done', type: 'refresh', id: 'promise-cards' };
        },
        reopen: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          load();
          const c = cards.find(x => x.id === event?.args?.id);
          if (c) { c.done = false; save(); }
          return { toast: zh ? '已重新打开' : 'Reopened', type: 'refresh', id: 'promise-cards' };
        },
        'copy-all': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          load();
          if (!cards.length) return { toast: zh ? '还没有卡片' : 'No cards yet' };
          const exportText = cards.map(c => `[${c.kind === 'decision' ? (zh ? '决定' : 'DECISION') : (zh ? '承诺' : 'PROMISE')}] ${c.done ? '✅' : '⬜'} ${c.text}`).join('\n');
          return { copy: exportText, toast: zh ? '已复制，可贴回对话让 AI 核对' : 'Copied' };
        },
        'clear-done': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          load();
          const before = cards.length;
          cards = cards.filter(c => !c.done);
          save();
          return { toast: zh ? `已清除 ${before - cards.length} 张已结` : `Cleared ${before - cards.length}`, type: 'refresh', id: 'promise-cards' };
        },
      },
    });
  });
}

export function activate() { load(); }
export function deactivate() { cards = []; }
