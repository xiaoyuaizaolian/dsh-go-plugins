// 小鲸鱼余额 —— dsh-go 原生插件：状态条 + 余额面板
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const name = 'dsh-go-whale-balance';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, '..');
const CACHE_TTL = 60_000;
const REFRESH_MS = 5 * 60 * 1000;

let cache = { at: 0, key: '', value: null };
let inflight = null;

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function localConfig() {
  return readJson(path.join(PLUGIN_DIR, 'config.json'), null) || {};
}
function findApiKey() {
  const env = String(process.env.DEEPSEEK_API_KEY || '').trim();
  if (env) return env;
  const lc = localConfig();
  if (typeof lc.apiKey === 'string' && lc.apiKey.trim()) return lc.apiKey.trim();
  const candidates = [];
  if (process.env.QQ_AGENT_DATA_DIR) candidates.push(path.join(process.env.QQ_AGENT_DATA_DIR, 'config.json'));
  candidates.push('/sdcard/deepseek/QQagent/data/config.json');
  candidates.push(path.join(os.homedir(), 'QQagent', 'data', 'config.json'));
  for (const f of candidates) {
    const c = readJson(f, null);
    const key = String(c?.api?.apiKey || '').trim();
    const base = String(c?.api?.baseUrl || '');
    if (key && base.includes('deepseek')) return key;
  }
  return '';
}
function baseUrl() {
  const lc = localConfig();
  const b = String(lc.baseUrl || process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
  return b || 'https://api.deepseek.com';
}

async function getBalance(force = false) {
  const key = findApiKey();
  if (!key) return { ok: false, code: 'no-key', error: '未配置 DeepSeek API Key' };
  const now = Date.now();
  if (!force && cache.value && cache.key === key && now - cache.at < CACHE_TTL) return cache.value;
  if (inflight && !force) return inflight;
  const run = (async () => {
    try {
      const res = await fetch(`${baseUrl()}/user/balance`, {
        headers: { accept: 'application/json', authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(12000),
      });
      const raw = await res.text().catch(() => '');
      let data = null;
      try { data = JSON.parse(raw); } catch { /* text */ }
      if (!res.ok) {
        return { ok: false, code: 'http', error: res.status === 401 ? 'API Key 无效或已过期' : `余额接口返回 ${res.status}` };
      }
      const infos = Array.isArray(data?.balance_infos) ? data.balance_infos : [];
      if (!infos.length) return { ok: false, code: 'empty', error: '账户里没有余额信息' };
      const list = infos.map((x) => ({
        currency: String(x.currency || 'CNY'),
        total: Number(x.total_balance) || 0,
        granted: Number(x.granted_balance) || 0,
        toppedUp: Number(x.topped_up_balance) || 0,
      }));
      const pick = list.find((x) => x.currency === 'CNY') || list[0];
      return {
        ok: true,
        isAvailable: data?.is_available === true,
        currency: pick.currency,
        total: pick.total,
        granted: pick.granted,
        toppedUp: pick.toppedUp,
      };
    } catch {
      return { ok: false, code: 'fetch', error: '余额读取失败' };
    }
  })();
  if (!force) inflight = run;
  try {
    const r = await run;
    if (r.ok) cache = { at: Date.now(), key, value: r };
    return r;
  } finally {
    if (inflight === run) inflight = null;
  }
}

function symbol(currency) { return currency === 'USD' ? '$' : '¥'; }
function money(v) { const n = Number(v); return Number.isFinite(n) ? n.toFixed(2) : '0.00'; }
function timeText() {
  try { return new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}
function stripText(b, zh) {
  if (!b.ok) {
    if (b.code === 'loading') return zh ? '小鲸鱼 读取中…' : 'Whale: loading…';
    if (zh) return b.code === 'no-key' ? '小鲸鱼 未配置Key' : '小鲸鱼 余额读取失败';
    return b.code === 'no-key' ? 'Whale: no API key' : 'Whale: balance failed';
  }
  return zh
    ? `小鲸鱼余额 ${symbol(b.currency)}${money(b.total)}`
    : `Whale ${symbol(b.currency)}${money(b.total)}`;
}
function panelData(b, zh) {
  if (!b.ok) {
    if (b.code === 'loading') {
      return {
        totalText: '…', toppedText: '…', grantedText: '…', currency: '…',
        statusText: zh ? '读取中' : 'Loading',
        updatedText: zh ? '正在读取余额' : 'Loading balance',
        note: '', tone: 'info',
      };
    }
    if (b.code === 'no-key') {
      return {
        totalText: '—', toppedText: '—', grantedText: '—', currency: '—',
        statusText: zh ? '未配置' : 'No key',
        updatedText: zh ? '请在插件 config.json 或 QQ Agent 配置 DeepSeek Key' : 'Add a DeepSeek API key in config.json',
        note: zh ? '支持环境变量 DEEPSEEK_API_KEY、插件 config.json、QQ Agent 配置' : 'Set DEEPSEEK_API_KEY, plugin config.json, or QQ Agent config',
        tone: 'warn',
      };
    }
    return {
      totalText: '—', toppedText: '—', grantedText: '—', currency: '—',
      statusText: zh ? '读取失败' : 'Failed',
      updatedText: b.error || (zh ? '请稍后再试' : 'Try again later'),
      note: b.error || '', tone: 'warn',
    };
  }
  const cur = symbol(b.currency);
  return {
    totalText: `${cur}${money(b.total)}`,
    toppedText: `${cur}${money(b.toppedUp)}`,
    grantedText: `${cur}${money(b.granted)}`,
    currency: b.currency,
    statusText: b.isAvailable ? (zh ? '可用' : 'Available') : (zh ? '不可用' : 'Unavailable'),
    updatedText: zh ? `更新于 ${timeText()}` : `Updated ${timeText()}`,
    note: zh ? '数据来自 DeepSeek 官方余额接口' : 'From the DeepSeek balance API',
    tone: b.isAvailable ? 'good' : 'warn',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    let panelEmit = null;
    let panelLocale = 'zh';
    const pushPanel = async (force) => {
      const b = await getBalance(force);
      if (!panelEmit) return;
      try { panelEmit(panelData(b, !String(panelLocale).startsWith('en'))); } catch { /* ignore */ }
    };

    ctx.dshGo.strip('whale-strip', (scope, emit, caps) => {
      let alive = true;
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      try { emit({ text: stripText({ ok: false, code: 'loading' }, zh), icon: 'wallet' }); } catch { /* ignore */ }
      const tick = async (force) => {
        const b = await getBalance(force);
        if (!alive) return;
        try { emit({ text: stripText(b, zh), icon: 'wallet', tone: b.ok ? (b.isAvailable ? 'good' : 'warn') : 'warn' }); } catch { /* ignore */ }
      };
      tick(false).catch(() => {});
      const timer = setInterval(() => { tick(true).catch(() => {}); }, REFRESH_MS);
      return () => { alive = false; clearInterval(timer); };
    });

    ctx.dshGo.panel('balance', {
      view: (scope, caps) => {
        const en = Boolean(caps && String(caps.locale || '').startsWith('en'));
        return {
          type: 'stack',
          title: en ? 'Whale · Balance' : '小鲸鱼 · 余额',
          children: [
            { type: 'metric', label: en ? 'Total' : '总余额', value: { $: 'data.totalText' }, tone: { $: 'data.tone' }, caption: { $: 'data.updatedText' } },
            {
              type: 'keyValue',
              items: [
                { label: en ? 'Topped up' : '充值余额', value: { $: 'data.toppedText' } },
                { label: en ? 'Granted' : '赠送余额', value: { $: 'data.grantedText' } },
                { label: en ? 'Currency' : '币种', value: { $: 'data.currency' } },
                { label: en ? 'Status' : '状态', value: { $: 'data.statusText' } },
              ],
            },
            { type: 'text', text: { $: 'data.note' }, tone: 'muted' },
            { type: 'actions', items: [{ label: en ? 'Refresh' : '刷新', action: 'refresh', icon: 'refresh' }] },
          ],
        };
      },
      data: (scope, emit, caps) => {
        let alive = true;
        panelEmit = emit;
        panelLocale = String(caps?.locale || 'zh');
        const zh = !panelLocale.startsWith('en');
        try { emit(panelData({ ok: false, code: 'loading' }, zh)); } catch { /* ignore */ }
        getBalance(false).then((b) => { if (alive) { try { emit(panelData(b, zh)); } catch { /* ignore */ } } });
        const timer = setInterval(() => {
          getBalance(true).then((b) => { if (alive) { try { emit(panelData(b, zh)); } catch { /* ignore */ } } });
        }, REFRESH_MS);
        return () => {
          alive = false;
          if (panelEmit === emit) panelEmit = null;
          clearInterval(timer);
        };
      },
      actions: {
        refresh: (scope, event) => {
          const zh = !String(event?.locale || panelLocale || 'zh').startsWith('en');
          pushPanel(true).catch(() => {});
          return { toast: zh ? '正在刷新余额' : 'Refreshing balance' };
        },
      },
    });
  });
}
