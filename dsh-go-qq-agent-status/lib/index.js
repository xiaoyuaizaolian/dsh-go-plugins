// QQ机器人状态 —— 输入框状态条 + 面板，读取本地 QQ Agent 控制台 /api/status
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-qq-agent-status';
const DSH_GO = process.env.DSH_HOME ? path.join(process.env.DSH_HOME, 'dsh-go') : path.join(os.homedir(), '.dsh', 'dsh-go');
const CFG_FILE = path.join(DSH_GO, 'qq-agent-status.json');

let panelEmit = null;
let panelLocale = 'zh';
let cache = { at: 0, raw: null, error: '' };

function statusUrl() {
  let fromCfg = '';
  try {
    const c = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8'));
    if (c && typeof c.url === 'string') fromCfg = c.url;
  } catch { /* ignore */ }
  return String(process.env.QQ_AGENT_URL || fromCfg || 'http://127.0.0.1:3210').replace(/\/+$/, '');
}
async function getRaw(force = false) {
  if (!force && cache.at && Date.now() - cache.at < 5000) return cache;
  let raw = null; let error = '';
  try {
    const res = await fetch(`${statusUrl()}/api/status`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    raw = await res.json();
  } catch (e) {
    error = String(e?.message ?? e).slice(0, 160);
  }
  cache = { at: Date.now(), raw, error };
  return cache;
}
function fmtTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(v);
}
function stripFrom(c, zh) {
  if (!c.raw) return { text: zh ? 'QQ离线 · 未连接' : 'QQ offline', tone: 'warn' };
  const online = c.raw?.onebot?.connected === true;
  const model = String(c.raw?.orchestrator?.model || '?');
  return { text: (online ? `QQ在线 · ${model}` : `QQ离线 · ${model}`).slice(0, 24), tone: online ? 'good' : 'warn' };
}
function panelData(c, zh) {
  const now = new Date();
  const tm = now.toLocaleTimeString('zh-CN', { hour12: false });
  const updatedText = zh ? `更新于 ${tm}` : `Updated ${tm}`;
  if (!c.raw) {
    return {
      statusText: zh ? '离线' : 'Offline', tone: 'warn', model: '—', tokensText: '—', costText: '—',
      cacheText: '—', runsText: '—', selfText: '—',
      note: c.error || (zh ? '未检测到 QQ Agent（127.0.0.1:3210）' : 'QQ Agent not reachable on 127.0.0.1:3210'),
      updatedText,
    };
  }
  const d = c.raw;
  const online = d?.onebot?.connected === true;
  const paused = d?.paused === true || d?.orchestrator?.paused === true;
  const u = d?.usage || {};
  const cost = Number(d?.cost?.cost);
  const ch = Number(d?.cacheHitRate);
  const self = d?.onebot?.self || {};
  const selfText = self?.nickname || self?.userId ? `${self?.nickname || ''}${self?.userId ? ` (${self.userId})` : ''}`.trim() : '—';
  return {
    statusText: online ? (paused ? (zh ? '已暂停' : 'Paused') : (zh ? '在线' : 'Online')) : (zh ? '离线' : 'Offline'),
    tone: online ? (paused ? 'warn' : 'good') : 'warn',
    model: String(d?.orchestrator?.model || '—'),
    tokensText: zh ? `${fmtTokens(u.totalTokens)} tokens` : `${fmtTokens(u.totalTokens)} tokens`,
    costText: Number.isFinite(cost) ? `¥${cost.toFixed(2)}` : '—',
    cacheText: Number.isFinite(ch) ? `${Math.round(ch * 100)}%` : '—',
    runsText: u.runs != null ? String(u.runs) : '—',
    selfText,
    note: zh ? '来自 QQ Agent 本地控制台 /api/status' : 'From the local QQ Agent console /api/status',
    updatedText,
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('qq-strip', (scope, emit, caps) => {
      let alive = true;
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      try { emit({ text: zh ? 'QQ状态 读取中…' : 'QQ status…', icon: 'robot' }); } catch { /* ignore */ }
      const push = async (force) => {
        const c = await getRaw(force);
        if (!alive) return;
        const s = stripFrom(c, zh);
        try { emit({ text: s.text, icon: 'robot', tone: s.tone }); } catch { /* ignore */ }
      };
      push(false).catch(() => {});
      const t = setInterval(() => { push(true).catch(() => {}); }, 30000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('qq', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? 'QQ机器人状态' : 'QQ Agent Status',
          children: [
            { type: 'metric', label: zh ? 'QQ 机器人' : 'QQ Agent', value: { $: 'data.statusText' }, tone: { $: 'data.tone' }, caption: { $: 'data.updatedText' } },
            {
              type: 'keyValue',
              items: [
                { label: zh ? '模型' : 'Model', value: { $: 'data.model' } },
                { label: zh ? '今日 Token' : 'Tokens today', value: { $: 'data.tokensText' } },
                { label: zh ? '今日费用（估算）' : 'Cost today', value: { $: 'data.costText' } },
                { label: zh ? '缓存命中率' : 'Cache hit', value: { $: 'data.cacheText' } },
                { label: zh ? '今日运行批次' : 'Runs today', value: { $: 'data.runsText' } },
                { label: zh ? '机器人账号' : 'Bot account', value: { $: 'data.selfText' } },
              ],
            },
            { type: 'text', text: { $: 'data.note' }, tone: 'muted' },
            { type: 'actions', items: [{ label: zh ? '刷新' : 'Refresh', action: 'refresh', icon: 'refresh' }] },
          ],
        };
      },
      data: (scope, emit, caps) => {
        let alive = true;
        panelEmit = emit;
        panelLocale = String(caps?.locale || 'zh');
        const zh = !panelLocale.startsWith('en');
        try { emit(panelData({ raw: null, error: '' }, zh)); } catch { /* ignore */ }
        const push = async (force) => {
          const c = await getRaw(force);
          if (alive) { try { panelEmit?.(panelData(c, zh)); } catch { /* ignore */ } }
        };
        push(false).catch(() => {});
        const t = setInterval(() => { push(true).catch(() => {}); }, 30000);
        return () => { alive = false; if (panelEmit === emit) panelEmit = null; clearInterval(t); };
      },
      actions: {
        refresh: (scope, event) => {
          const zh = !String(event?.locale || panelLocale || 'zh').startsWith('en');
          getRaw(true).then((c) => { try { panelEmit?.(panelData(c, zh)); } catch { /* ignore */ } });
          return { toast: zh ? '正在刷新…' : 'Refreshing…' };
        },
      },
    });
  });
}
