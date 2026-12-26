// 会话计时（Session Timer）—— 纯计时：开始 / 暂停 / 重置，状态条显示已用时长
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-session-timer';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'session-timer.json');

let st = null;
function load() {
  if (st) return st;
  st = { running: false, startedAt: 0, elapsedMs: 0 };
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      st = {
        running: !!raw.running,
        startedAt: Number(raw.startedAt) || 0,
        elapsedMs: Number(raw.elapsedMs) || 0,
      };
    }
  } catch { /* ignore */ }
  return st;
}
function save() {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(st)); } catch { /* ignore */ }
}
function elapsed() {
  const s = load();
  return Math.max(0, (s.elapsedMs || 0) + (s.running && s.startedAt ? Date.now() - s.startedAt : 0));
}
function fmt(ms) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s2 = total % 60;
  const mm = String(m).padStart(2, '0'), ss = String(s2).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function stripInfo(zh) {
  const e = elapsed();
  const label = zh ? '会话计时' : 'Timer';
  return { text: `${label} ${fmt(e)}`.slice(0, 24), tone: 'info' };
}

function panelData(zh) {
  const s = load();
  return {
    elapsedText: fmt(elapsed()),
    stateText: s.running ? (zh ? '计时中 ●' : 'running ●') : (elapsed() > 0 ? (zh ? '已暂停' : 'paused') : (zh ? '未开始' : 'idle')),
    tone: s.running ? 'good' : (elapsed() > 0 ? 'warn' : 'info'),
    hintText: zh
      ? '简单计时器：开始 → 自动走；暂停 → 停止累计；重置 → 归零。供你衡量一次对话/一轮任务用了多久，不打断对话。'
      : 'Simple timer: start, pause, reset. Counts how long a conversation/task takes.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('session-timer-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'clock', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 5000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('session-timer', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '会话计时' : 'Session Timer',
          children: [
            { type: 'metric', label: zh ? '已用时' : 'Elapsed', value: { $: 'data.elapsedText' }, tone: { $: 'data.tone' }, caption: { $: 'data.stateText' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '开始' : 'Start', action: 'start', icon: 'play', style: 'primary' },
              { label: zh ? '暂停' : 'Pause', action: 'pause', icon: 'pause' },
              { label: zh ? '重置' : 'Reset', action: 'reset', icon: 'refresh' },
            ] },
          ],
        };
      },
      data: (scope, emit, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        const push = () => { try { emit(panelData(zh)); } catch { /* ignore */ } };
        push();
        const t = setInterval(push, 5000);
        return () => { clearInterval(t); };
      },
      actions: {
        start: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const s = load();
          if (!s.running) { s.startedAt = Date.now(); s.running = true; save(); }
          return { toast: zh ? '开始计时' : 'Started', type: 'refresh', id: 'session-timer' };
        },
        pause: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const s = load();
          if (s.running) { s.elapsedMs = elapsed(); s.startedAt = 0; s.running = false; save(); }
          return { toast: zh ? '已暂停' : 'Paused', type: 'refresh', id: 'session-timer' };
        },
        reset: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          st = { running: false, startedAt: 0, elapsedMs: 0 };
          save();
          return { toast: zh ? '已重置' : 'Reset', type: 'refresh', id: 'session-timer' };
        },
      },
    });
  });
}

export function activate() { load(); }
export function deactivate() {}
