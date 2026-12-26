// 峰谷行情（Peak Calendar）—— 当前时段与下一个最划算时段提示
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-peak-calendar';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'peak-calendar.json');

const DEFAULTS = { offStart: 23, offEnd: 7, lastRatio: null, records: [] };
let cfg = null;

function load() {
  if (cfg) return cfg;
  cfg = { ...DEFAULTS, records: [] };
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      cfg = { ...cfg, ...raw };
      if (!Array.isArray(cfg.records)) cfg.records = [];
    }
  } catch { /* ignore */ }
  return cfg;
}
function save() {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(cfg)); } catch { /* ignore */ }
}

function periodOf(h) {
  const c = load();
  const s = Number(c.offStart), e = Number(c.offEnd);
  if (s > e ? (h >= s || h < e) : (h >= s && h < e)) return 'off';
  if (h >= 9 && h < 18) return 'peak';
  return 'normal';
}

function nextOffStart(now = new Date()) {
  const startH = Number(load().offStart);
  const n = new Date(now);
  n.setMinutes(0, 0, 0);
  n.setHours(startH);
  if (n <= now) n.setDate(n.getDate() + 1);
  return n;
}
function hm(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h}小时${m % 60}分` : `${m}分`;
}

function stripInfo(zh) {
  const p = periodOf(new Date().getHours());
  const next = hm(nextOffStart().getTime() - Date.now());
  const label = zh ? { off: '低峰', normal: '平峰', peak: '高峰' }[p] : p;
  const text = p === 'off'
    ? (zh ? `峰谷 · 低峰中 ${label}` : `Peak · off ${label}`)
    : (zh ? `峰谷 · ${label} 距低峰 ${next}` : `Peak · ${p} · off in ${next}`);
  return { text: text.slice(0, 24), tone: p === 'off' ? 'good' : p === 'peak' ? 'warn' : 'info', p };
}

function panelData(zh) {
  const c = load();
  const p = periodOf(new Date().getHours());
  const next = hm(nextOffStart().getTime() - Date.now());
  const recs = c.records.slice(-8).reverse().map(r => ({
    label: `${r.day} · ${r.ratio}x`,
    subtitle: r.note || (zh ? '手动记录' : 'manual'),
    tone: r.ratio <= 0.6 ? 'good' : r.ratio >= 1.5 ? 'warn' : 'info',
  }));
  return {
    periodText: zh ? { off: '低峰（最划算）', normal: '平峰', peak: '高峰' }[p] : p,
    tone: p === 'off' ? 'good' : p === 'peak' ? 'warn' : 'info',
    nextText: p === 'off' ? (zh ? '当前正是低峰时段' : 'Already off-peak') : (zh ? `距下一个低峰 ${next}` : `Next off-peak in ${next}`),
    lastRatioText: c.lastRatio != null ? `${c.lastRatio}x` : (zh ? '未记录' : 'not recorded'),
    records: recs.length ? recs : [{ label: zh ? '还没有记录，选一个倍率试试' : 'No records yet', tone: 'muted' }],
    options: [
      { label: zh ? '记录：0.5x' : '0.5x', value: '0.5' },
      { label: zh ? '记录：0.8x' : '0.8x', value: '0.8' },
      { label: zh ? '记录：1.0x' : '1.0x', value: '1.0' },
      { label: zh ? '记录：1.5x' : '1.5x', value: '1.5' },
    ],
    hintText: zh
      ? '低峰时段默认 23:00–07:00；低峰用高档模型更划算。每天实测一次倍率记录，形成自己的行情表。倍率默认仅为参考，请以实际账单为准。'
      : 'Off-peak default 23:00–07:00. Record daily ratio to build your own market table. Reference only.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('peak-calendar-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'calendar', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 60_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('peak-calendar', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '峰谷行情' : 'Peak Calendar',
          children: [
            { type: 'metric', label: zh ? '当前时段' : 'Current period', value: { $: 'data.periodText' }, tone: { $: 'data.tone' }, caption: { $: 'data.nextText' } },
            { type: 'keyValue', items: [
              { label: zh ? '最近记录倍率' : 'Last ratio', value: { $: 'data.lastRatioText' } },
            ] },
            { type: 'list', title: zh ? '最近记录' : 'Recent records', items: { $: 'data.records' } },
            { type: 'options', id: 'rec-ratio', options: { $: 'data.options' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
          ],
        };
      },
      data: (scope, emit, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        const push = () => { try { emit(panelData(zh)); } catch { /* ignore */ } };
        push();
        const t = setInterval(push, 60_000);
        return () => { clearInterval(t); };
      },
      actions: {
        'rec-ratio': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const v = Number(event?.value);
          const c = load();
          if (Number.isFinite(v)) {
            const d = new Date();
            const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            c.lastRatio = v;
            c.records.push({ day, ratio: v, at: d.getTime() });
            if (c.records.length > 100) c.records = c.records.slice(-100);
            save();
          }
          return { toast: zh ? `已记录 ${v}x` : `Recorded ${v}x`, type: 'refresh', id: 'peak-calendar' };
        },
      },
    });
  });
}

export function activate() { load(); }
export function deactivate() { cfg = null; }
