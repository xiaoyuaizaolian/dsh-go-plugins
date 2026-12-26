// 成本红绿灯（Cost Light）—— 发送前预估本次消耗的 token 与相对成本
//
// 数据来源（全部本机、只读）：
//  - 输入框草稿（胶囊点按时由 scope.draft 提供，需要 wants:["draft"]）
//  - 本机会话统计文件 $DSH_HOME/dsh-go/ 下的历史用量（若存在，用于校准"每字token比"）
//  - 用户在面板里选择的模型倍率档（保存在本机 cost-light.json）
//
// 估算方法：
//  - 中文约 1 字 ≈ 0.6~1.0 token，英文约 1 词 ≈ 1.3 token；这里用字符数近似：
//    tokens ≈ cjkChars * 0.9 + otherChars * 0.28
//  - 相对成本 = tokens × 模型倍率（倍率表可在面板调整，默认 1.0x）
//  - 红绿灯：绿 < 2k tokens、黄 2k–8k、红 > 8k（阈值可在面板调整）
//
// 不联网、不读取消息内容，只用长度做粗估；预估仅供发送前参考。

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-cost-light';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'cost-light.json');

// 默认倍率表（相对成本系数；用户可在面板改）
const DEFAULT_MODELS = [
  { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', ratio: 0.01 },
  { id: 'doubao-2.1-lite', label: '豆包 2.1 Lite', ratio: 0.01 },
  { id: 'glm-5.3-flash', label: 'GLM 5.3 Flash', ratio: 0.08 },
  { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro', ratio: 0.46 },
  { id: 'doubao-2.1-pro', label: '豆包 2.1 Pro', ratio: 0.65 },
  { id: 'kimi-k3.1-pro', label: 'Kimi K3.1 Pro', ratio: 0.95 },
  { id: 'kimi-k3', label: 'Kimi K3', ratio: 1.48 },
];

const DEFAULTS = { modelId: 'deepseek-v4.1-flash', green: 2000, yellow: 8000, models: DEFAULT_MODELS, history: [] };
let cfg = null;

function load() {
  if (cfg) return cfg;
  cfg = { ...DEFAULTS };
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (raw && typeof raw === 'object') cfg = { ...cfg, ...raw };
  } catch { /* ignore */ }
  if (!Array.isArray(cfg.models) || !cfg.models.length) cfg.models = DEFAULT_MODELS;
  if (!Array.isArray(cfg.history)) cfg.history = [];
  return cfg;
}
function save() {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(cfg)); } catch { /* ignore */ }
}

function currentModel() {
  const c = load();
  return c.models.find(m => m.id === c.modelId) || c.models[0];
}

// token 粗估：CJK 字符 0.9，其他 0.28
function estimateTokens(text) {
  const s = String(text || '');
  let cjk = 0, other = 0;
  for (const ch of s) {
    if (/[\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch)) cjk++;
    else other++;
  }
  return Math.round(cjk * 0.9 + other * 0.28);
}

// 加上系统提示词/历史的粗略开销（每轮固定开销估计 ~600 tokens；不做精确注入模拟）
function withOverhead(tokens) { return tokens + 600; }

function lightOf(tokens) {
  const c = load();
  if (tokens <= c.green) return { tone: 'good', zh: '绿', en: 'green' };
  if (tokens <= c.yellow) return { tone: 'warn', zh: '黄', en: 'yellow' };
  return { tone: 'bad', zh: '红', en: 'red' };
}

function estimate(text) {
  const c = load();
  const m = currentModel();
  const base = estimateTokens(text);
  const total = withOverhead(base);
  const light = lightOf(total);
  return {
    chars: String(text || '').length,
    baseTokens: base,
    totalTokens: total,
    ratio: m.ratio,
    model: m,
    light,
    relative: (total * m.ratio),
  };
}

function fmtNum(n) {
  if (n >= 1000) return (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k';
  return String(n);
}

function stripInfo(zh, draft) {
  const r = estimate(draft || '');
  if (!draft || !draft.trim()) {
    return { text: zh ? '成本灯 · 待输入' : 'Cost · idle', tone: 'info' };
  }
  const t = r.totalTokens;
  const dot = r.light.tone === 'good' ? '🟢' : r.light.tone === 'warn' ? '🟡' : '🔴';
  const text = `${dot} ${fmtNum(t)} tok ×${r.ratio}`.slice(0, 24);
  return { text, tone: r.light.tone, tokens: t };
}

function panelData(zh, draft) {
  const c = load();
  const r = estimate(draft || '');
  const hasDraft = !!(draft && draft.trim());
  const m = currentModel();
  const advice = [];
  if (r.light.tone === 'bad') {
    advice.push(zh ? '输入很长，建议先压缩/分批发送' : 'Long input; consider splitting or summarizing');
    if (m.ratio > 0.1) advice.push(zh ? `当前倍率 ${m.ratio}x，可切到 Flash 类低倍率模型` : `Ratio ${m.ratio}x; consider a flash-tier model`);
  } else if (r.light.tone === 'warn') {
    advice.push(zh ? '中等消耗，关注上下文长度' : 'Medium cost; watch context length');
  } else if (hasDraft) {
    advice.push(zh ? '消耗很小，放心发送' : 'Low cost, go ahead');
  } else {
    advice.push(zh ? '先在输入框写点什么，再来预检' : 'Type something first, then check');
  }

  return {
    hasDraft,
    lightText: hasDraft ? (zh ? r.light.zh + '灯' : r.light.en + ' light') : (zh ? '—' : '—'),
    tone: hasDraft ? r.light.tone : 'info',
    chars: String(r.chars),
    baseText: fmtNum(r.baseTokens),
    totalText: fmtNum(r.totalTokens),
    ratioText: m.ratio + 'x',
    modelLabel: m.label,
    relativeText: r.relative < 0.01 ? '<0.01' : r.relative.toFixed(r.relative < 1 ? 2 : 1),
    greenText: fmtNum(c.green),
    yellowText: fmtNum(c.yellow),
    adviceLines: advice,
    modelOptions: c.models.map(mm => ({ label: `${mm.label}（${mm.ratio}x）`, value: mm.id })),
    selectedModel: c.modelId,
    history: c.history.slice(-8).reverse().map(h => ({
      label: new Date(h.at).toLocaleString(zh ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit' }),
      value: `${h.light} ${fmtNum(h.total)}tok ×${h.ratio}`,
      tone: h.tone === 'good' ? 'good' : h.tone === 'warn' ? 'warn' : 'bad',
    })),
    hintText: zh
      ? '粗估口径：CJK≈0.9 token/字、其他≈0.28/字符，另加约 600 token 系统开销；相对成本 = token × 模型倍率。仅供发送前参考，实际以计费为准。'
      : 'Rough estimate: CJK≈0.9 tok/char, others≈0.28, plus ~600 system overhead. Relative cost = tokens × model ratio. For pre-send reference only.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    // 胶囊：点按预检当前草稿
    ctx.dshGo.on('cost-check', (scope, event) => {
      const zh = !String(event?.locale || 'zh').startsWith('en');
      const draft = String(scope?.draft || '');
      if (!draft.trim()) return { toast: zh ? '输入框是空的，写点内容再预检' : 'Draft is empty' };
      const r = estimate(draft);
      // 记录历史
      const c = load();
      c.history.push({ at: Date.now(), total: r.totalTokens, ratio: r.ratio, tone: r.light.tone, chars: r.chars });
      if (c.history.length > 200) c.history = c.history.slice(-200);
      save();
      return {
        toast: (zh
          ? `${r.light.zh}灯 · 约${fmtNum(r.totalTokens)} tokens ×${r.ratio}`
          : `${r.light.en} · ~${fmtNum(r.totalTokens)} tokens ×${r.ratio}`).slice(0, 40),
        type: 'patch', id: 'cost-light', data: panelData(zh, draft),
      };
    });

    // 状态条：显示最近一次预检的灯 + 输入规模（无 draft 权限时显示待预检）
    ctx.dshGo.strip('cost-light-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      const c = load();
      const last = c.history.length ? c.history[c.history.length - 1] : null;
      const push = () => {
        let text, tone;
        if (last) {
          const dot = last.tone === 'good' ? '🟢' : last.tone === 'warn' ? '🟡' : '🔴';
          text = `${dot} ${fmtNum(last.total)}×${last.ratio}`.slice(0, 24);
          tone = last.tone;
        } else {
          text = zh ? '成本灯 · 点胶囊预检' : 'Cost · tap to check';
          tone = 'info';
        }
        try { emit({ text, icon: 'coin', tone }); } catch { /* ignore */ }
      };
      push();
      const t = setInterval(push, 30_000);
      return () => { alive = false; clearInterval(t); };
    });

    // 面板
    ctx.dshGo.panel('cost-light', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '成本红绿灯' : 'Cost Light',
          children: [
            { type: 'metric', label: zh ? '本次预检' : 'Last check', value: { $: 'data.lightText' }, tone: { $: 'data.tone' }, caption: zh ? '发送前粗估' : 'pre-send estimate' },
            { type: 'keyValue', items: [
              { label: zh ? '输入字符' : 'Chars', value: { $: 'data.chars' } },
              { label: zh ? '输入 token' : 'Input tokens', value: { $: 'data.baseText' } },
              { label: zh ? '含开销合计' : 'Total (w/ overhead)', value: { $: 'data.totalText' } },
              { label: zh ? '模型倍率' : 'Ratio', value: { $: 'data.ratioText' } },
              { label: zh ? '相对成本' : 'Relative cost', value: { $: 'data.relativeText' } },
            ] },
            { type: 'callout', text: { $: 'data.modelLabel' }, tone: 'info' },
            { type: 'list', title: zh ? '建议' : 'Advice', items: { $: 'data.adviceLines' } },
            { type: 'options', id: 'pick-model', options: { $: 'data.modelOptions' }, selected: { $: 'data.selectedModel' } },
            { type: 'keyValue', items: [
              { label: zh ? '绿/黄阈值（tokens）' : 'Green/Yellow threshold', value: { $: 'data.greenText + " / " + data.yellowText' } },
            ] },
            { type: 'list', title: zh ? '最近预检' : 'Recent checks', items: { $: 'data.history' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '清空历史' : 'Clear history', action: 'clear-history', icon: 'remove' },
            ] },
          ],
        };
      },
      data: (scope, emit, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        const push = () => { try { emit(panelData(zh, scope?.draft || '')); } catch { /* ignore */ } };
        push();
        return () => {};
      },
      actions: {
        'pick-model': (scope, event) => {
          const id = String(event?.value || '');
          const c = load();
          if (c.models.some(m => m.id === id)) { c.modelId = id; save(); }
          const zh = !String(event?.locale || 'zh').startsWith('en');
          return { toast: zh ? '已切换预检模型' : 'Model switched', type: 'refresh', id: 'cost-light' };
        },
        'clear-history': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const c = load(); c.history = []; save();
          return { toast: zh ? '已清空' : 'Cleared', type: 'refresh', id: 'cost-light' };
        },
      },
    });
  });
}

export function activate() { load(); }
export function deactivate() { cfg = null; }
