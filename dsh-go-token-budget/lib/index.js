// 每日预算（Token Budget）—— 结合今日预检记录，管理每日 token 预算与进度
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-token-budget';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const COST_FILE = path.join(DSH_DIR, 'cost-light.json');
const BUDGET_FILE = path.join(DSH_DIR, 'token-budget.json');

function loadBudget() {
  try {
    const raw = JSON.parse(fs.readFileSync(BUDGET_FILE, 'utf8'));
    if (raw && Number.isFinite(Number(raw.budget)) && Number(raw.budget) > 0) return { budget: Number(raw.budget) };
  } catch { /* ignore */ }
  return { budget: 20000 };
}
function saveBudget(b) {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(BUDGET_FILE, JSON.stringify({ budget: b })); } catch { /* ignore */ }
}
function loadCost() {
  try {
    const raw = JSON.parse(fs.readFileSync(COST_FILE, 'utf8'));
    if (raw && Array.isArray(raw.history)) return raw.history;
  } catch { /* ignore */ }
  return [];
}
const isToday = (at, n = new Date()) => new Date(Number(at)).toDateString() === n.toDateString();

function usedToday() {
  return loadCost().filter(x => x && isToday(x.at)).reduce((s, x) => s + (Number(x.total) || 0), 0);
}
function fmtK(n) {
  if (n >= 10000) return (n / 1000).toFixed(0) + 'k';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(Math.round(n));
}
function pct(used, budget) { return Math.min(999, Math.round((used / Math.max(1, budget)) * 100)); }

function stripInfo(zh) {
  const { budget } = loadBudget();
  const used = usedToday();
  const p = pct(used, budget);
  return {
    text: (zh ? `预算 ${p}% ${fmtK(used)}/${fmtK(budget)}` : `Budget ${p}% ${fmtK(used)}/${fmtK(budget)}`).slice(0, 24),
    tone: p < 70 ? 'good' : p < 100 ? 'warn' : 'bad',
  };
}

function panelData(zh) {
  const { budget } = loadBudget();
  const used = usedToday();
  const p = pct(used, budget);
  const left = Math.max(0, budget - used);
  return {
    usedText: fmtK(used),
    budgetText: fmtK(budget),
    leftText: fmtK(left),
    pctText: p + '%',
    tone: p < 70 ? 'good' : p < 100 ? 'warn' : 'bad',
    options: [
      { label: zh ? '预算 5k' : '5k', value: '5000' },
      { label: zh ? '预算 20k' : '20k', value: '20000' },
      { label: zh ? '预算 50k' : '50k', value: '50000' },
      { label: zh ? '预算 100k' : '100k', value: '100000' },
    ],
    hintText: zh
      ? '今日用量来自 cost-light 的预检历史（同一天累加 total），不是真实计费。预算只做每日提醒用；超过 100% 状态条变红提醒。'
      : 'Usage sums today\'s cost-light checks; not real billing. Budget is a reminder only.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('token-budget-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'wallet', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 60_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('token-budget', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '每日预算' : 'Token Budget',
          children: [
            { type: 'metric', label: zh ? '今日已用' : 'Used today', value: { $: 'data.usedText' }, tone: { $: 'data.tone' }, caption: { $: 'data.pctText' } },
            { type: 'keyValue', items: [
              { label: zh ? '每日预算' : 'Daily budget', value: { $: 'data.budgetText' } },
              { label: zh ? '剩余' : 'Remaining', value: { $: 'data.leftText' } },
              { label: zh ? '使用比例' : 'Percent', value: { $: 'data.pctText' } },
            ] },
            { type: 'options', id: 'pick-budget', options: { $: 'data.options' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '刷新' : 'Refresh', action: 'refresh', icon: 'refresh', style: 'primary' },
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
        'pick-budget': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const v = Number(event?.value);
          if (Number.isFinite(v) && v > 0) saveBudget(v);
          return { toast: zh ? `每日预算设为 ${fmtK(v)}` : `Budget set to ${fmtK(v)}`, type: 'refresh', id: 'token-budget' };
        },
        refresh: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          return { toast: zh ? '已刷新' : 'Refreshed', type: 'refresh', id: 'token-budget' };
        },
      },
    });
  });
}

export function activate() { loadBudget(); }
export function deactivate() {}
