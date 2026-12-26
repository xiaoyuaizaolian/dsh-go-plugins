// 一句话日报（Daily Brief）—— 汇总本机当日数据成一段可复制的日记
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-daily-brief';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const P = (...a) => path.join(DSH_DIR, ...a);

function rj(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
function today(n = new Date()) {
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}
const sameDay = (at, n = new Date()) => new Date(Number(at)).toDateString() === n.toDateString();

function collect() {
  const cost = rj(P('cost-light.json'));
  const history = Array.isArray(cost?.history) ? cost.history : [];
  const todayH = history.filter(x => x && sameDay(x.at));
  const checks = todayH.length;
  const peak = todayH.reduce((m, x) => Math.max(m, Number(x.total) || 0), 0);

  const cards = rj(P('promise-cards.json'));
  const openCards = Array.isArray(cards) ? cards.filter(c => c && !c.done).length : 0;

  const seat = rj(P('seat-doctor-cache.json'));
  const seatScore = seat && Number.isFinite(Number(seat.score)) ? Number(seat.score) : null;

  const power = rj(P('power-mode.json'));
  const powerMode = power && power.mode ? String(power.mode) : null;

  return { checks, peak, openCards, seatScore, powerMode };
}

function fmtK(n) {
  return n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n);
}

function briefText(zh) {
  const d = new Date();
  const c = collect();
  const date = zh ? `${d.getMonth() + 1}月${d.getDate()}日` : `${d.getMonth() + 1}/${d.getDate()}`;
  if (zh) {
    const parts = [`${date} 使用小结`];
    parts.push(`预检 ${c.checks} 次${c.checks ? `（峰值约 ${fmtK(c.peak)} tokens）` : ''}`);
    parts.push(`未结承诺 ${c.openCards} 张`);
    if (c.seatScore != null) parts.push(`座位体检 ${c.seatScore} 分`);
    if (c.powerMode) parts.push(`当前档位 ${c.powerMode}`);
    return parts.join('；') + '。';
  }
  const parts = [`${date} brief`];
  parts.push(`${c.checks} cost checks${c.checks ? ` (peak ~${fmtK(c.peak)} tokens)` : ''}`);
  parts.push(`${c.openCards} open promises`);
  if (c.seatScore != null) parts.push(`seat score ${c.seatScore}`);
  return parts.join('; ') + '.';
}

function stripInfo(zh) {
  const c = collect();
  return {
    text: zh
      ? `日报 · 今日预检 ${c.checks} 次`
      : `Brief · ${c.checks} checks today`,
    tone: c.checks ? 'good' : 'info',
  };
}

function panelData(zh) {
  const c = collect();
  return {
    checksText: String(c.checks),
    peakText: c.checks ? `~${fmtK(c.peak)} tokens` : '—',
    openText: String(c.openCards),
    seatText: c.seatScore != null ? `${c.seatScore} 分` : (zh ? '未运行座位体检' : 'not run'),
    powerText: c.powerMode || '—',
    brief: briefText(zh),
    hintText: zh
      ? '汇总来源（只读）：cost-light.json 的今日预检记录、promise-cards.json 未结数、seat-doctor-cache.json 分数、power-mode.json 档位。数据不存在时自动留空。'
      : 'Sources (read-only): cost-light, promise-cards, seat-doctor-cache, power-mode. Missing data is skipped.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('daily-brief-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'document', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 120_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('daily-brief', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '一句话日报' : 'Daily Brief',
          children: [
            { type: 'metric', label: zh ? '今日预检' : 'Checks today', value: { $: 'data.checksText' }, caption: { $: 'data.peakText' } },
            { type: 'keyValue', items: [
              { label: zh ? '未结承诺' : 'Open promises', value: { $: 'data.openText' } },
              { label: zh ? '座位体检' : 'Seat score', value: { $: 'data.seatText' } },
              { label: zh ? '当前档位' : 'Power mode', value: { $: 'data.powerText' } },
            ] },
            { type: 'text', text: { $: 'data.brief' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制日报' : 'Copy brief', action: 'copy-brief', icon: 'copy', style: 'primary' },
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
        'copy-brief': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          return { copy: briefText(zh), toast: zh ? '日报已复制' : 'Brief copied' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
