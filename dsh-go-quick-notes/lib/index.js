// 速记便签 —— 记便签 / 存 AI 回复 / 面板管理
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';

export const name = 'dsh-go-quick-notes';
const DSH_GO = process.env.DSH_HOME ? path.join(process.env.DSH_HOME, 'dsh-go') : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_GO, 'quick-notes.json');

let panelEmit = null;
let panelLocale = 'zh';

function load() {
  try {
    const arr = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    return Array.isArray(arr) ? arr.filter((x) => x && typeof x.text === 'string' && x.id) : [];
  } catch { return []; }
}
function save(list) {
  try {
    fs.mkdirSync(DSH_GO, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(list.slice(0, 200), null, 2));
  } catch { /* ignore */ }
}
function add(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  const list = load();
  const note = { id: randomUUID(), text: t.slice(0, 4000), at: Date.now() };
  list.unshift(note);
  save(list);
  return note;
}
function titleOf(t) {
  return (String(t).split(/\r?\n/)[0] || '').replace(/\s+/g, ' ').trim().slice(0, 40) || '（无标题）';
}
function timeText(ms) {
  try { return new Date(Number(ms)).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }); } catch { return ''; }
}
function makeData(zh) {
  const notes = load();
  return {
    countText: zh ? `${notes.length} 条` : `${notes.length}`,
    hint: notes.length
      ? (zh ? '点一条便签，把内容放入输入框；最新在最上面。' : 'Tap a note to insert it into the draft; newest first.')
      : (zh ? '还没有便签。复制文字后点「+ → 记便签」，或长按 AI 回复选「存便签」。' : 'No notes yet. Copy text and tap "+ → Add note", or long-press an AI reply → Save note.'),
    items: notes.slice(0, 30).map((n) => ({
      title: titleOf(n.text),
      subtitle: `${timeText(n.at)} · ${n.text.length}${zh ? '字' : ' chars'}`,
      action: { id: 'insert-note', args: { id: n.id } },
    })),
  };
}
function zhOf(event) { return !String(event?.locale || panelLocale || 'zh').startsWith('en'); }

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.on('note-add', (scope, event) => {
      const zh = zhOf(event);
      const text = String(scope?.clipboard || '').trim() || String(scope?.draft || '').trim();
      if (!text) return { toast: zh ? '剪贴板和输入框都是空的' : 'Clipboard and draft are empty' };
      add(text);
      return { open: 'panel:notes', toast: zh ? '已记成便签' : 'Saved to Quick Notes' };
    });

    ctx.dshGo.on('note-save', (scope, event) => {
      const zh = zhOf(event);
      const text = String(scope?.message || '').trim() || String(scope?.clipboard || '').trim();
      if (!text) return { toast: zh ? '没有可保存的内容' : 'Nothing to save' };
      add(text);
      return { open: 'panel:notes', toast: zh ? '已存成便签' : 'Saved to Quick Notes' };
    });

    ctx.dshGo.panel('notes', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '速记便签' : 'Quick Notes',
          children: [
            { type: 'metric', label: zh ? '便签数' : 'Notes', value: { $: 'data.countText' } },
            { type: 'text', text: { $: 'data.hint' }, tone: 'muted' },
            { type: 'list', items: { $: 'data.items' } },
            {
              type: 'actions',
              items: [
                { label: zh ? '复制最新' : 'Copy latest', action: 'copy-latest', icon: 'copy' },
                { label: zh ? '删除最新' : 'Delete latest', action: 'delete-latest', icon: 'remove' },
                { label: zh ? '刷新' : 'Refresh', action: 'refresh', icon: 'refresh' },
              ],
            },
          ],
        };
      },
      data: (scope, emit, caps) => {
        panelEmit = emit;
        panelLocale = String(caps?.locale || 'zh');
        emit(makeData(!panelLocale.startsWith('en')));
        return () => { if (panelEmit === emit) panelEmit = null; };
      },
      actions: {
        'insert-note': (scope, event) => {
          const zh = zhOf(event);
          const id = String(event?.value?.id || '');
          const note = load().find((n) => String(n.id) === id);
          if (!note) return { toast: zh ? '这条便签已经不在了' : 'This note no longer exists' };
          return { insert: note.text.slice(0, 2000), toast: zh ? '已放入输入框' : 'Inserted into draft' };
        },
        'copy-latest': (scope, event) => {
          const zh = zhOf(event);
          const notes = load();
          if (!notes.length) return { toast: zh ? '还没有便签' : 'No notes yet' };
          return { copy: notes[0].text.slice(0, 8000), toast: zh ? '已复制最新便签' : 'Copied latest note' };
        },
        'delete-latest': (scope, event) => {
          const zh = zhOf(event);
          const notes = load();
          if (!notes.length) return { toast: zh ? '还没有便签' : 'No notes yet' };
          notes.shift();
          save(notes);
          return { patch: makeData(zh), toast: zh ? '已删除最新便签' : 'Deleted latest note' };
        },
        refresh: (scope, event) => {
          const zh = zhOf(event);
          return { patch: makeData(zh), toast: zh ? '已刷新' : 'Refreshed' };
        },
      },
    });
  });
}
