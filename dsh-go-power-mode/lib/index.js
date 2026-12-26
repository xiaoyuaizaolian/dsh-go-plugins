// 电量/时段档位（Power Mode）—— 按时段与手动档位推荐模型与推理强度
//
// 设计原则：不读取系统电量 API（JS 运行时拿不到，也不越权），而是
//  1) 用户手动选档：Boost（高档）/ Normal（标准）/ Saver（省额度）
//  2) 按时段自动建议：深夜 23:00-07:00 提示可用高档（低峰），白天提示省档
//  3) 输出「建议模型 + 推理强度」并可一键复制成提示词片段
//
// 档位表（可在面板调整倍率）：
//  Boost  → 高倍率模型 + 高推理（deepseek-v4-pro 0.46x / doubao-2.1-pro 0.65x）
//  Normal → 中倍率（glm-5.3 0.80x）
//  Saver  → 低倍率 Flash（deepseek-v4.1-flash 0.01x / glm-5.3-flash 0.08x）
//
// 全部本机；不联网。

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-power-mode';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'power-mode.json');

const DEFAULTS = {
  mode: 'auto',            // auto | boost | normal | saver
  offPeakStart: 23,        // 低峰开始（小时）
  offPeakEnd: 7,           // 低峰结束（小时）
};
const MODELS = {
  boost: { label: { zh: '高档 · 豆包2.1 Pro / DeepSeek V4 Pro', en: 'Boost · Doubao Pro / DS V4 Pro' }, model: 'doubao-2.1-pro', ratio: 0.65, effort: 3 },
  normal: { label: { zh: '标准 · GLM 5.3', en: 'Normal · GLM 5.3' }, model: 'glm-5.3', ratio: 0.80, effort: 2 },
  saver: { label: { zh: '省档 · DeepSeek V4.1 Flash', en: 'Saver · DS V4.1 Flash' }, model: 'deepseek-v4.1-flash', ratio: 0.01, effort: 1 },
};

let cfg = null;
function load() {
  if (cfg) return cfg;
  cfg = { ...DEFAULTS };
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (raw && typeof raw === 'object') cfg = { ...cfg, ...raw };
  } catch { /* ignore */ }
  if (!MODELS[cfg.mode]) cfg.mode = 'auto';
  return cfg;
}
function save() {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(cfg)); } catch { /* ignore */ }
}

function isOffPeak(d = new Date()) {
  const c = load();
  const h = d.getHours();
  const s = c.offPeakStart, e = c.offPeakEnd;
  return s > e ? (h >= s || h < e) : (h >= s && h < e);
}

// auto 档：低峰 → boost，白天 → saver（用户可覆盖为固定档）
function effectiveMode() {
  const c = load();
  if (c.mode !== 'auto') return c.mode;
  return isOffPeak() ? 'boost' : 'saver';
}

function stripInfo(zh) {
  const c = load();
  const mode = effectiveMode();
  const m = MODELS[mode];
  const off = isOffPeak();
  const icon = mode === 'boost' ? '🚀' : mode === 'saver' ? '🪫' : '🔋';
  const text = `${icon} ${zh ? { boost: '高档', normal: '标准', saver: '省档' }[mode] : mode} ${off ? (zh ? '·低峰' : '·off-peak') : ''}`.slice(0, 24);
  return { text, tone: mode === 'boost' ? 'good' : mode === 'saver' ? 'info' : 'warn', mode };
}

function panelData(zh) {
  const c = load();
  const mode = effectiveMode();
  const m = MODELS[mode];
  const off = isOffPeak();
  const snippet = `（模型建议：${m.model}；推理强度：${m.effort}/3；倍率 ${m.ratio}x）`;
  return {
    mode,
    modeText: zh ? { boost: '🚀 高档', normal: '🔋 标准', saver: '🪫 省档' }[mode] : mode,
    tone: mode === 'boost' ? 'good' : mode === 'saver' ? 'info' : 'warn',
    sourceText: c.mode === 'auto'
      ? (zh ? `自动（按时段；当前${off ? '处于' : '不在'}低峰 ${c.offPeakStart}:00–${c.offPeakEnd}:00）` : `auto (off-peak now: ${off})`)
      : (zh ? '手动指定' : 'manual'),
    modelText: m.label[zh ? 'zh' : 'en'],
    ratioText: m.ratio + 'x',
    effortText: `${m.effort} / 3`,
    snippet,
    snippetText: snippet,
    hintText: zh
      ? '低峰时段（默认 23:00–07:00）自动建议高档模型——错峰又快；白天自动建议省档 Flash 保额度。切到手动档可固定。复制片段粘贴进对话即可让 AI 按此执行。'
      : 'Off-peak hours suggest boost models; daytime suggests saver. Copy the snippet into chat to apply.',
    options: [
      { label: zh ? '自动（按时段）' : 'Auto (by hours)', value: 'auto' },
      { label: zh ? '固定高档' : 'Always boost', value: 'boost' },
      { label: zh ? '固定标准' : 'Always normal', value: 'normal' },
      { label: zh ? '固定省档' : 'Always saver', value: 'saver' },
    ],
    selected: c.mode,
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('power-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'clock', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 60_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('power-mode', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '电量/时段档位' : 'Power Mode',
          children: [
            { type: 'metric', label: zh ? '当前档位' : 'Current mode', value: { $: 'data.modeText' }, tone: { $: 'data.tone' }, caption: { $: 'data.sourceText' } },
            { type: 'keyValue', items: [
              { label: zh ? '推荐模型' : 'Model', value: { $: 'data.modelText' } },
              { label: zh ? '消耗倍率' : 'Ratio', value: { $: 'data.ratioText' } },
              { label: zh ? '推理强度' : 'Effort', value: { $: 'data.effortText' } },
            ] },
            { type: 'text', text: { $: 'data.snippetText' }, tone: 'muted' },
            { type: 'options', id: 'pick-mode', options: { $: 'data.options' }, selected: { $: 'data.selected' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制片段' : 'Copy snippet', action: 'copy-snippet', icon: 'copy', style: 'primary' },
            ] },
          ],
        };
      },
      data: (scope, emit, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        const push = () => { try { emit(panelData(zh)); } catch { /* ignore */ } };
        push();
        const t = setInterval(push, 300_000);   // 5 分钟刷一次时段判断
        return () => { clearInterval(t); };
      },
      actions: {
        'pick-mode': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const v = String(event?.value || 'auto');
          const c = load();
          if (['auto', 'boost', 'normal', 'saver'].includes(v)) { c.mode = v; save(); }
          return { toast: zh ? '档位已切换' : 'Mode switched', type: 'refresh', id: 'power-mode' };
        },
        'copy-snippet': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const c = load();
          const mode = effectiveMode();
          const m = MODELS[mode];
          return { copy: `（模型建议：${m.model}；推理强度：${m.effort}/3；倍率 ${m.ratio}x）`, toast: zh ? '已复制模型片段' : 'Snippet copied' };
        },
      },
    });
  });
}

export function activate() { load(); }
export function deactivate() { cfg = null; }
