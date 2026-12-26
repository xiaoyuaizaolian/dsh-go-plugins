// 护眼提醒（Eye Guard）—— 20-20-20 法则：每 20 分钟提醒看远处 20 秒
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-eye-guard';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'eye-guard.json');
const LIMIT_MIN = 20;

function load() {
  let s = { since: 0 };
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (raw && typeof raw === 'object') s = { since: Number(raw.since) || 0 };
  } catch { /* ignore */ }
  if (!s.since) { s.since = Date.now(); save(s); }
  return s;
}
function save(s) {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(s)); } catch { /* ignore */ }
}
function elapsedMin() {
  const s = load();
  return Math.max(0, Math.floor((Date.now() - s.since) / 60000));
}
function over() { return elapsedMin() >= LIMIT_MIN; }

function stripInfo(zh) {
  const m = elapsedMin();
  if (over()) {
    return { text: zh ? '👀 护眼：该看远处 20 秒' : '👀 Eye: look far for 20s', tone: 'warn' };
  }
  return {
    text: zh ? `护眼 · 已用 ${m} 分钟` : `Eye · ${m} min in`,
    tone: m >= LIMIT_MIN - 5 ? 'warn' : 'info',
  };
}

function panelData(zh) {
  const m = elapsedMin();
  return {
    minText: zh ? `${m} 分钟` : `${m} min`,
    tone: over() ? 'warn' : m >= LIMIT_MIN - 5 ? 'warn' : 'good',
    statusText: over() ? (zh ? '该让眼睛休息了 ⚠' : 'Time to rest ⚠') : (zh ? '未到提醒时间' : 'Below threshold'),
    hintText: zh
      ? '20-20-20 法则：每用眼 20 分钟，看 20 英尺（约 6 米）外 20 秒。点「已休息」重新计时；本插件只做提醒，不打断对话。'
      : '20-20-20 rule: every 20 min look 20 ft away for 20 s. Tap "Rested" to restart.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('eye-guard-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'clock', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 60_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('eye-guard', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '护眼提醒' : 'Eye Guard',
          children: [
            { type: 'metric', label: zh ? '已连续使用' : 'Continuous use', value: { $: 'data.minText' }, tone: { $: 'data.tone' }, caption: { $: 'data.statusText' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '已休息，重新计时' : 'Rested, restart', action: 'rest', icon: 'check', style: 'primary' },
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
        rest: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          save({ since: Date.now() });
          return { toast: zh ? '已重新计时，继续注意用眼' : 'Timer restarted', type: 'refresh', id: 'eye-guard' };
        },
      },
    });
  });
}

export function activate() { load(); }
export function deactivate() {}
