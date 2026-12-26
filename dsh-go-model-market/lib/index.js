// 模型行情榜（Model Market）—— 内置倍率参考表，按性价比排序，记录今日选择
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-model-market';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'model-market.json');

// 参考倍率（相对系数，仅作性价比排序参考；以实际账单为准）
const MODELS = [
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', ratio: 0.01, note: '最省' },
  { id: 'doubao-2.1-lite', name: '豆包 2.1 Lite', ratio: 0.01, note: '免费额度多' },
  { id: 'glm-5.3-flash', name: 'GLM 5.3 Flash', ratio: 0.08, note: '快' },
  { id: 'kimi-k3.1-lite', name: 'Kimi K3.1 Lite', ratio: 0.12, note: '轻量' },
  { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', ratio: 0.46, note: '质量高' },
  { id: 'doubao-2.1-pro', name: '豆包 2.1 Pro', ratio: 0.65, note: '中文强' },
  { id: 'kimi-k3.1-pro', name: 'Kimi K3.1 Pro', ratio: 0.95, note: '长文' },
  { id: 'kimi-k3', name: 'Kimi K3', ratio: 1.48, note: '旗舰' },
];

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (raw && typeof raw === 'object') return { pickId: raw.pickId || '', day: raw.day || '' };
  } catch { /* ignore */ }
  return { pickId: '', day: '' };
}
function save(d) {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(d)); } catch { /* ignore */ }
}
function dayKey(n = new Date()) {
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}
function best() { return MODELS.slice().sort((a, b) => a.ratio - b.ratio)[0]; }

function stripInfo(zh) {
  const b = best();
  return { text: (zh ? `模型榜 · ${b.name.split(' ')[0]} ${b.ratio}x 最省` : `Market · ${b.id} ${b.ratio}x`).slice(0, 24), tone: 'good' };
}

function panelData(zh) {
  const d = load();
  const b = best();
  const pick = MODELS.find(m => m.id === d.pickId) || null;
  const ranked = MODELS.slice().sort((a, b2) => a.ratio - b2.ratio);
  return {
    bestText: b.name,
    bestRatioText: b.ratio + 'x',
    pickText: pick ? `${pick.name}（${pick.ratio}x）` : (zh ? '未选' : 'not chosen'),
    pickDay: d.day || '—',
    listItems: ranked.map((m, i) => ({
      label: `${i + 1}. ${m.name} · ${m.ratio}x`,
      subtitle: m.note || '',
      trailing: m.ratio <= 0.1 ? (zh ? '省' : 'cheap') : m.ratio >= 0.9 ? (zh ? '贵' : 'pricey') : '',
      tone: m.ratio <= 0.1 ? 'good' : m.ratio >= 0.9 ? 'warn' : 'info',
    })),
    options: ranked.slice(0, 5).map(m => ({ label: `${m.name} ${m.ratio}x`, value: m.id })),
    hintText: zh
      ? '倍率是内置参考表（相对系数），不同时段与渠道会有变动，请以此处顺序评估性价比；选中后会记录「今日推荐使用」到本机。'
      : 'Built-in reference ratios for value ranking only; actual billing may vary.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('model-market-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'chart', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 300_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('model-market', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '模型行情榜' : 'Model Market',
          children: [
            { type: 'metric', label: zh ? '当前最划算' : 'Best value', value: { $: 'data.bestText' }, tone: 'good', caption: { $: 'data.bestRatioText' } },
            { type: 'keyValue', items: [
              { label: zh ? '今日推荐' : 'Today pick', value: { $: 'data.pickText' } },
              { label: zh ? '记录日期' : 'Recorded', value: { $: 'data.pickDay' } },
            ] },
            { type: 'list', title: zh ? '性价比榜（低→高）' : 'Ranking (low→high)', items: { $: 'data.listItems' } },
            { type: 'options', id: 'pick-model', options: { $: 'data.options' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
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
        'pick-model': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const id = String(event?.value || '');
          if (!MODELS.some(m => m.id === id)) return { toast: zh ? '未知模型' : 'Unknown model' };
          save({ pickId: id, day: dayKey() });
          return { toast: zh ? '已记录今日推荐模型' : 'Recorded today pick', type: 'refresh', id: 'model-market' };
        },
      },
    });
  });
}

export function activate() { load(); }
export function deactivate() {}
