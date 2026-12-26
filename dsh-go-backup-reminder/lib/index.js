// 备份提醒（Backup Reminder）—— 记录上次备份时间，超期在状态条提醒
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-backup-reminder';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'backup-reminder.json');

function load() {
  let c = { lastAt: 0, days: 7 };
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (raw && typeof raw === 'object') c = { ...c, ...raw };
  } catch { /* ignore */ }
  if (!Number.isFinite(Number(c.days)) || Number(c.days) <= 0) c.days = 7;
  return c;
}
function save(c) {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(c)); } catch { /* ignore */ }
}
function daysSince(at) {
  if (!at) return Infinity;
  return Math.floor((Date.now() - Number(at)) / 86400000);
}

function stripInfo(zh) {
  const c = load();
  if (!c.lastAt) return { text: zh ? '备份提醒 · 未记录' : 'Backup · not recorded', tone: 'warn' };
  const d = daysSince(c.lastAt);
  const over = d >= c.days;
  return {
    text: zh ? `备份提醒 · 已 ${d} 天${over ? '（超期）' : ''}` : `Backup · ${d}d${over ? ' (overdue)' : ''}`,
    tone: over ? 'warn' : 'good',
  };
}

function panelData(zh) {
  const c = load();
  const d = daysSince(c.lastAt);
  const over = d >= c.days;
  return {
    lastText: c.lastAt ? new Date(c.lastAt).toLocaleString(zh ? 'zh-CN' : 'en-US') : (zh ? '还没记录' : 'never'),
    sinceText: c.lastAt ? (zh ? `已 ${d} 天` : `${d}d ago`) : '—',
    daysText: zh ? `${c.days} 天` : `${c.days}d`,
    statusText: !c.lastAt ? (zh ? '先记录一次' : 'record once') : over ? (zh ? '该备份了 ⚠' : 'time to back up ⚠') : (zh ? '✓ 未超期' : '✓ ok'),
    tone: over ? 'warn' : 'good',
    options: [
      { label: zh ? '每 3 天' : 'every 3d', value: '3' },
      { label: zh ? '每 7 天' : 'every 7d', value: '7' },
      { label: zh ? '每 14 天' : 'every 14d', value: '14' },
      { label: zh ? '每 30 天' : 'every 30d', value: '30' },
    ],
    hintText: zh
      ? '在 DSH Go 里导出对话/配置备份后，点「记录已备份」重置计时。本插件只记时间与间隔，不执行备份也不联网。'
      : 'After exporting a backup in DSH Go, tap "Mark backed up". Stores only time and interval.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('backup-reminder-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'save', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 600_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('backup-reminder', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '备份提醒' : 'Backup Reminder',
          children: [
            { type: 'metric', label: zh ? '上次备份' : 'Last backup', value: { $: 'data.sinceText' }, tone: { $: 'data.tone' }, caption: { $: 'data.lastText' } },
            { type: 'keyValue', items: [
              { label: zh ? '提醒间隔' : 'Interval', value: { $: 'data.daysText' } },
              { label: zh ? '状态' : 'Status', value: { $: 'data.statusText' } },
            ] },
            { type: 'options', id: 'pick-days', options: { $: 'data.options' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '记录已备份' : 'Mark backed up', action: 'mark', icon: 'check', style: 'primary' },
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
        mark: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const c = load();
          c.lastAt = Date.now();
          save(c);
          return { toast: zh ? '已记录这次备份' : 'Backup recorded', type: 'refresh', id: 'backup-reminder' };
        },
        'pick-days': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const v = Number(event?.value);
          if (Number.isFinite(v) && v > 0) { const c = load(); c.days = v; save(c); }
          return { toast: zh ? `提醒间隔 ${v} 天` : `Interval ${v}d`, type: 'refresh', id: 'backup-reminder' };
        },
      },
    });
  });
}

export function activate() { load(); }
export function deactivate() {}
