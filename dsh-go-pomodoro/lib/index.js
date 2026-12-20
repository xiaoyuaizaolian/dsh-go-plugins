// 番茄钟 —— 输入框上方倒计时 + 面板控制（25 分钟专注 / 5 分钟休息）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-pomodoro';
const FOCUS_SEC = 25 * 60;
const BREAK_SEC = 5 * 60;
const DATA_DIR = process.env.DSH_HOME ? path.join(process.env.DSH_HOME, 'dsh-go') : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DATA_DIR, 'pomodoro.json');

let state = { phase: 'idle', endsAt: 0, paused: false, remainSec: 0, completed: 0, day: '' };
let ticker = null;

function dayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function save() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(state)); } catch { /* ignore */ }
}
function ensureDay() {
  const d = dayKey();
  if (state.day !== d) { state.day = d; state.completed = 0; }
}
function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (raw && typeof raw === 'object') state = { ...state, ...raw };
  } catch { /* ignore */ }
  ensureDay();
  if ((state.phase === 'focus' || state.phase === 'break') && !state.paused && state.endsAt && Date.now() >= state.endsAt) {
    if (state.phase === 'focus') state.completed += 1;
    state.phase = 'idle'; state.endsAt = 0; state.paused = false; state.remainSec = 0;
    save();
  }
}
function leftSec() {
  ensureDay();
  if (state.phase !== 'focus' && state.phase !== 'break') return 0;
  if (state.paused) return Math.max(0, Math.ceil(Number(state.remainSec) || 0));
  return Math.max(0, Math.ceil((Number(state.endsAt) - Date.now()) / 1000));
}
function fmt(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function tick() {
  if (state.phase === 'idle' || state.paused) return;
  if (Date.now() < Number(state.endsAt)) return;
  if (state.phase === 'focus') {
    state.phase = 'break'; state.endsAt = Date.now() + BREAK_SEC * 1000; state.completed += 1;
  } else {
    state.phase = 'idle'; state.endsAt = 0;
  }
  save();
}
function startFocus() { state.phase = 'focus'; state.paused = false; state.remainSec = 0; state.endsAt = Date.now() + FOCUS_SEC * 1000; save(); }
function startBreak() { state.phase = 'break'; state.paused = false; state.remainSec = 0; state.endsAt = Date.now() + BREAK_SEC * 1000; save(); }
function togglePause() {
  if (state.phase === 'idle') return 'idle';
  if (state.paused) {
    state.endsAt = Date.now() + Math.max(0, Number(state.remainSec) || 0) * 1000;
    state.paused = false; state.remainSec = 0;
  } else {
    state.remainSec = leftSec();
    state.paused = true;
  }
  save();
  return 'ok';
}
function reset() { state.phase = 'idle'; state.endsAt = 0; state.paused = false; state.remainSec = 0; save(); }

function stripInfo(zh) {
  ensureDay();
  const left = leftSec();
  if (state.phase === 'idle') {
    return { text: zh ? '番茄钟 25:00' : 'Pomodoro 25:00', tone: 'info', phase: 'idle' };
  }
  if (state.phase === 'focus') {
    const text = state.paused ? (zh ? `已暂停 ${fmt(left)}` : `Paused ${fmt(left)}`) : (zh ? `专注 ${fmt(left)}` : `Focus ${fmt(left)}`);
    return { text, tone: state.paused ? 'warn' : 'good', phase: 'focus' };
  }
  const text = state.paused ? (zh ? `已暂停 ${fmt(left)}` : `Paused ${fmt(left)}`) : (zh ? `休息 ${fmt(left)}` : `Break ${fmt(left)}`);
  return { text, tone: state.paused ? 'warn' : 'good', phase: 'break' };
}
function panelData(zh) {
  const left = leftSec();
  const phaseText = state.phase === 'idle' ? (zh ? '待开始' : 'Idle')
    : state.phase === 'focus' ? (state.paused ? (zh ? '专注（已暂停）' : 'Focus (paused)') : (zh ? '专注中' : 'Focus'))
      : (state.paused ? (zh ? '休息（已暂停）' : 'Break (paused)') : (zh ? '休息中' : 'Break'));
  return {
    remainText: state.phase === 'idle' ? '25:00' : fmt(left),
    phaseText,
    completedText: zh ? `${state.completed} 个` : `${state.completed}`,
    hintText: zh ? '开始后会自动倒计时；专注结束自动进入 5 分钟休息。今日完成数每天清零。' : 'It counts down automatically; focus auto-switches to a 5-minute break. Daily count resets each day.',
    tone: state.phase === 'idle' ? 'info' : (state.paused ? 'warn' : 'good'),
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('pomodoro-strip', (scope, emit, caps) => {
      let alive = true;
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      const push = () => {
        if (!alive) return;
        const s = stripInfo(zh);
        try { emit({ text: s.text, icon: 'clock', tone: s.tone }); } catch { /* ignore */ }
      };
      push();
      const t = setInterval(push, 1000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('pomodoro', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '番茄钟' : 'Pomodoro',
          children: [
            { type: 'metric', label: zh ? '剩余' : 'Remaining', value: { $: 'data.remainText' }, tone: { $: 'data.tone' }, caption: { $: 'data.phaseText' } },
            { type: 'keyValue', items: [{ label: zh ? '今日完成' : 'Today', value: { $: 'data.completedText' } }] },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            {
              type: 'actions',
              items: [
                { label: zh ? '开始专注' : 'Focus', action: 'focus', icon: 'play', style: 'primary' },
                { label: zh ? '开始休息' : 'Break', action: 'break', icon: 'clock' },
                { label: zh ? '暂停/继续' : 'Pause / Resume', action: 'pause', icon: 'pause' },
                { label: zh ? '重置' : 'Reset', action: 'reset', icon: 'refresh' },
              ],
            },
          ],
        };
      },
      data: (scope, emit, caps) => {
        let alive = true;
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        const push = () => { if (alive) { try { emit(panelData(zh)); } catch { /* ignore */ } } };
        push();
        const t = setInterval(push, 1000);
        return () => { alive = false; clearInterval(t); };
      },
      actions: {
        focus: (scope, event) => { startFocus(); return { toast: !String(event?.locale || 'zh').startsWith('en') ? '开始专注 25 分钟' : 'Focus started (25 min)' }; },
        break: (scope, event) => { startBreak(); return { toast: !String(event?.locale || 'zh').startsWith('en') ? '开始休息 5 分钟' : 'Break started (5 min)' }; },
        pause: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const r = togglePause();
          if (r === 'idle') return { toast: zh ? '还没开始，先点开始专注' : 'Not started yet' };
          return { toast: zh ? (state.paused ? '已暂停' : '已继续') : (state.paused ? 'Paused' : 'Resumed') };
        },
        reset: (scope, event) => { reset(); return { toast: !String(event?.locale || 'zh').startsWith('en') ? '已重置' : 'Reset' }; },
      },
    });
  });
}

export function activate() {
  load();
  if (!ticker) { ticker = setInterval(tick, 1000); ticker.unref?.(); }
}
export function deactivate() { if (ticker) clearInterval(ticker); ticker = null; }
