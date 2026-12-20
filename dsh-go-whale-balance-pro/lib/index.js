// 小鲸鱼余额 Pro —— 多 DeepSeek API Key 余额、低余额提醒、今日消耗估算
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-whale-balance-pro';
const DSH_GO = process.env.DSH_HOME ? path.join(process.env.DSH_HOME, 'dsh-go') : path.join(os.homedir(), '.dsh', 'dsh-go');
const CFG_FILE = path.join(DSH_GO, 'whale-balance-pro.json');
const STATE_FILE = path.join(DSH_GO, 'whale-balance-pro-state.json');

let panelEmit = null;
let panelLocale = 'zh';
let cache = { at: 0, data: null };

function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
function writeJson(file, val) {
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(val, null, 2)); } catch { /* ignore */ }
}
function config() {
  const c = readJson(CFG_FILE, {}) || {};
  return {
    accounts: Array.isArray(c.accounts) ? c.accounts : [],
    lowBalance: Number(c.lowBalance ?? 5),
    refreshMinutes: Math.max(1, Number(c.refreshMinutes) || 10),
  };
}
function fallbackAccount() {
  const envKey = String(process.env.DEEPSEEK_API_KEY || '').trim();
  if (envKey) return { name: 'DeepSeek', apiKey: envKey, baseUrl: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com' };
  const candidates = [];
  if (process.env.QQ_AGENT_DATA_DIR) candidates.push(path.join(process.env.QQ_AGENT_DATA_DIR, 'config.json'));
  candidates.push('/sdcard/deepseek/QQagent/data/config.json');
  candidates.push(path.join(os.homedir(), 'QQagent', 'data', 'config.json'));
  for (const f of candidates) {
    const c = readJson(f, null);
    const key = String(c?.api?.apiKey || '').trim();
    const base = String(c?.api?.baseUrl || '');
    if (key && base.includes('deepseek')) return { name: 'DeepSeek', apiKey: key, baseUrl: base };
  }
  return null;
}
function accounts() {
  const c = config();
  const list = c.accounts
    .filter((a) => a && String(a.apiKey || '').trim())
    .map((a) => ({ name: String(a.name || '账户').slice(0, 20), apiKey: String(a.apiKey).trim(), baseUrl: String(a.baseUrl || 'https://api.deepseek.com') }));
  if (list.length) return list;
  const fb = fallbackAccount();
  return fb ? [fb] : [];
}
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function symbol(currency) { return currency === 'USD' ? '$' : '¥'; }
function money(v) { const n = Number(v); return Number.isFinite(n) ? n.toFixed(2) : '0.00'; }
function timeText() { try { return new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } }

async function fetchOne(acc) {
  try {
    let base = String(acc.baseUrl || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
    if (base.endsWith('/v1')) base = base.slice(0, -3);
    const res = await fetch(`${base}/user/balance`, { headers: { accept: 'application/json', authorization: `Bearer ${acc.apiKey}` }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(res.status === 401 ? 'Key 无效或过期' : `HTTP ${res.status}`);
    const d = await res.json();
    const infos = Array.isArray(d?.balance_infos) ? d.balance_infos : [];
    const pick = infos.find((x) => x.currency === 'CNY') || infos[0];
    if (!pick) throw new Error('没有余额信息');
    return {
      name: acc.name, currency: String(pick.currency || 'CNY'),
      total: Number(pick.total_balance) || 0, toppedUp: Number(pick.topped_up_balance) || 0,
      granted: Number(pick.granted_balance) || 0, isAvailable: d?.is_available === true,
    };
  } catch (e) {
    return { name: acc.name, error: String(e?.message ?? e).slice(0, 120) };
  }
}
async function fetchAll() {
  const list = accounts();
  if (!list.length) return { ok: false, error: '未配置 API Key', accounts: [], agg: 0, currency: 'CNY', low: false, lowBalance: config().lowBalance, dailyUsed: 0 };
  const results = await Promise.all(list.map(fetchOne));
  const valid = results.filter((x) => !x.error);
  const cny = valid.filter((x) => x.currency === 'CNY');
  const currency = cny.length ? 'CNY' : (valid[0]?.currency || 'CNY');
  const agg = (cny.length ? cny : valid).reduce((s, x) => s + (Number(x.total) || 0), 0);
  const c = config();
  const low = valid.some((x) => Number(x.total) < c.lowBalance);
  let dailyUsed = 0;
  if (valid.length) {
    const st = readJson(STATE_FILE, null) || {};
    const today = todayKey();
    if (st.day !== today) {
      writeJson(STATE_FILE, { day: today, baseline: agg, last: agg, updatedAt: Date.now() });
    } else {
      let baseline = Number(st.baseline) || agg;
      const last = Number(st.last);
      if (Number.isFinite(last) && agg > last) baseline += agg - last;
      dailyUsed = Math.max(0, baseline - agg);
      writeJson(STATE_FILE, { day: today, baseline, last: agg, updatedAt: Date.now(), dailyUsed });
    }
  }
  return { ok: true, accounts: results, agg, currency, low, lowBalance: c.lowBalance, dailyUsed, error: '' };
}
async function getData(force = false) {
  const ttl = Math.max(1, config().refreshMinutes) * 60 * 1000;
  if (!force && cache.data && Date.now() - cache.at < ttl) return cache.data;
  const data = await fetchAll();
  cache = { at: Date.now(), data };
  return data;
}
function stripInfo(d, zh) {
  if (!d) return { text: zh ? '小鲸鱼Pro 读取中…' : 'Whale Pro loading…', tone: 'info' };
  if (!d.ok) {
    if (d.error === '未配置 API Key') return { text: zh ? '小鲸鱼Pro 未配置Key' : 'Whale Pro: no key', tone: 'warn' };
    return { text: zh ? '小鲸鱼Pro 读取失败' : 'Whale Pro failed', tone: 'warn' };
  }
  const sym = symbol(d.currency);
  if (d.low) return { text: (zh ? `余额低 ${sym}${money(d.agg)}` : `Low ${sym}${money(d.agg)}`).slice(0, 24), tone: 'warn' };
  return { text: (zh ? `小鲸鱼Pro ${sym}${money(d.agg)}` : `WhalePro ${sym}${money(d.agg)}`).slice(0, 24), tone: 'good' };
}
function panelData(d, zh) {
  const updatedText = zh ? `更新于 ${timeText()}` : `Updated ${timeText()}`;
  if (!d) return { totalText: '…', dailyText: '…', accountsText: '', note: zh ? '正在读取余额…' : 'Loading balance…', statusText: zh ? '读取中' : 'Loading', tone: 'info', updatedText, thresholdText: '', countText: '' };
  if (!d.ok) {
    return {
      totalText: '—', dailyText: '—', accountsText: '', statusText: zh ? '未配置' : 'No key', tone: 'warn', updatedText,
      thresholdText: zh ? '—' : '—', countText: '0',
      note: zh ? `在 ${CFG_FILE} 中填写 apiKey；或设置 DEEPSEEK_API_KEY；也会自动读取 QQ Agent 配置。` : `Add an API key in ${CFG_FILE}, or set DEEPSEEK_API_KEY.`,
    };
  }
  const sym = symbol(d.currency);
  const accountsText = d.accounts.map((a) => a.error ? `${a.name} 读取失败` : `${a.name} ${symbol(a.currency)}${money(a.total)}`).join(' · ').slice(0, 300);
  return {
    totalText: `${sym}${money(d.agg)}`,
    dailyText: `${sym}${money(d.dailyUsed)}`,
    countText: String(d.accounts.length),
    thresholdText: `${symbol('CNY')}${money(d.lowBalance)}`,
    accountsText,
    statusText: d.low ? (zh ? '有账户余额偏低' : 'Low balance') : (zh ? '余额正常' : 'OK'),
    tone: d.low ? 'warn' : 'good',
    note: zh ? `数据来自 DeepSeek 官方余额接口 · ${CFG_FILE}` : `From the DeepSeek balance API · ${CFG_FILE}`,
    updatedText,
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('whale-pro-strip', (scope, emit, caps) => {
      let alive = true;
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      const push = async (force) => {
        const d = await getData(force);
        if (!alive) return;
        const s = stripInfo(d, zh);
        try { emit({ text: s.text, icon: 'wallet', tone: s.tone }); } catch { /* ignore */ }
      };
      push(false).catch(() => {});
      const t = setInterval(() => { push(true).catch(() => {}); }, Math.max(1, config().refreshMinutes) * 60 * 1000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('balance-pro', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '小鲸鱼余额 Pro' : 'Whale Balance Pro',
          children: [
            { type: 'metric', label: zh ? '合计余额' : 'Total', value: { $: 'data.totalText' }, tone: { $: 'data.tone' }, caption: { $: 'data.updatedText' } },
            {
              type: 'keyValue',
              items: [
                { label: zh ? '今日消耗（估算）' : 'Today (est.)', value: { $: 'data.dailyText' } },
                { label: zh ? '账户数' : 'Accounts', value: { $: 'data.countText' } },
                { label: zh ? '低余额阈值' : 'Low threshold', value: { $: 'data.thresholdText' } },
                { label: zh ? '状态' : 'Status', value: { $: 'data.statusText' } },
              ],
            },
            { type: 'text', text: { $: 'data.accountsText' }, tone: 'muted' },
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
        try { emit(panelData(null, zh)); } catch { /* ignore */ }
        const push = async (force) => {
          const d = await getData(force);
          if (alive) { try { panelEmit?.(panelData(d, zh)); } catch { /* ignore */ } }
        };
        push(false).catch(() => {});
        const t = setInterval(() => { push(true).catch(() => {}); }, Math.max(1, config().refreshMinutes) * 60 * 1000);
        return () => { alive = false; if (panelEmit === emit) panelEmit = null; clearInterval(t); };
      },
      actions: {
        refresh: (scope, event) => {
          const zh = !String(event?.locale || panelLocale || 'zh').startsWith('en');
          getData(true).then((d) => { try { panelEmit?.(panelData(d, zh)); } catch { /* ignore */ } });
          return { toast: zh ? '正在刷新…' : 'Refreshing…' };
        },
      },
    });
  });
}
