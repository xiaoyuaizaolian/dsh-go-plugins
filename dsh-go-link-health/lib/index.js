// 链路健康（Link Health）—— 把本地豆包 Agent 网关的自适应稳定性数据可视化
//
// 数据来源：豆包 Agent 网关（127.0.0.1:7865）的诊断接口：
//   GET /__admin/stability   → 健康分、失败分类、重试预算、退避基数、账号评分
//   GET /__admin/keepalive   → 保活开关、上次/下次保活时间、每账号结果
// 认证：读 $DSH_HOME/dsh-go/link-health.json 里用户填的 API Key（或网关默认配置文件）。
//
// 没有网关在跑时：状态条显示「未配置/离线」，面板给配置引导。本插件不写任何网关数据。

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-link-health';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const CFG_FILE = path.join(DSH_DIR, 'link-health.json');
// 豆包 Agent 网关的配置（里面有 api_key）
const GW_CFG = '/root/doubao-agent/gateway/config.json';

const DEFAULTS = { baseUrl: 'http://127.0.0.1:7865', apiKey: '' };
let cfg = null;
let lastSnap = null;    // 最近一次成功拉取的快照
let lastErr = '';

function load() {
  if (cfg) return cfg;
  cfg = { ...DEFAULTS };
  try {
    const raw = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8'));
    if (raw && typeof raw === 'object') cfg = { ...cfg, ...raw };
  } catch { /* ignore */ }
  if (!cfg.apiKey) {
    // 尝试从网关配置拿默认 Key（本机文件，不外传）
    try {
      const gw = JSON.parse(fs.readFileSync(GW_CFG, 'utf8'));
      if (gw.api_key) cfg.apiKey = gw.api_key;
    } catch { /* ignore */ }
  }
  return cfg;
}
function save() {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(CFG_FILE, JSON.stringify(cfg)); } catch { /* ignore */ }
}

async function fetchJSON(url, key, signal, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers = key ? { Authorization: 'Bearer ' + key } : {};
    const r = await fetch(url, { headers, signal: ctrl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

async function pull() {
  const c = load();
  const base = String(c.baseUrl || '').replace(/\/$/, '');
  if (!base) throw new Error('未配置网关地址');
  const [st, ka] = await Promise.all([
    fetchJSON(base + '/__admin/stability', c.apiKey, undefined, 8000),
    fetchJSON(base + '/__admin/keepalive', c.apiKey, undefined, 8000).catch(() => null),
  ]);
  return { st, ka, at: Date.now() };
}

function summarize(snap) {
  const s = snap.st || {};
  const ka = snap.ka || {};
  const total = Number(s.total_tries) || 0;
  const auth = Number(s.auth_fails) || 0;
  const risk = Number(s.risk_fails) || 0;
  const net = Number(s.net_fails) || 0;
  const fails = auth + risk + net;
  const okRate = total > 0 ? Math.max(0, Math.min(100, ((total - fails) / total) * 100)) : null;
  const accounts = s.account_scores && typeof s.account_scores === 'object' ? Object.entries(s.account_scores) : [];
  const worst = accounts.sort((a, b) => a[1] - b[1])[0];
  const nextKa = ka.next_run ? new Date(ka.next_run) : null;
  const kaMin = nextKa ? Math.max(0, Math.round((nextKa.getTime() - Date.now()) / 60000)) : null;
  return {
    total, auth, risk, net, okRate,
    retry: s.retry_budget ?? s.retry_budgets ?? s.retry_budget,
    alpha: s.learning_rate ?? s.alpha,
    accounts: accounts.length,
    worst: worst ? { id: worst[0], score: Math.round(worst[1] * 100) } : null,
    keepalive: {
      enabled: ka.enabled === true,
      running: ka.running === true,
      intervalHours: ka.interval_hours,
      nextMin: kaMin,
      lastRun: ka.last_run ? new Date(ka.last_run).toLocaleString('zh-CN') : null,
    },
    at: snap.at,
  };
}

function healthTone(z) {
  if (z.okRate == null) return 'info';
  if (z.okRate >= 99) return 'good';
  if (z.okRate >= 90) return 'warn';
  return 'bad';
}

function stripInfo(zh) {
  if (!lastSnap) {
    return { text: zh ? (lastErr ? '链路：' + lastErr.slice(0, 18) : '链路健康 · 未连接') : 'Link: offline', tone: 'info' };
  }
  const z = summarize(lastSnap);
  if (z.okRate == null) return { text: zh ? '链路健康 · 暂无数据' : 'Link: no data yet', tone: 'info' };
  const icon = z.okRate >= 99 ? '🟢' : z.okRate >= 90 ? '🟡' : '🔴';
  const text = `${icon} ${z.okRate.toFixed(1)}% 重试${z.retry ?? '—'} 保活${z.keepalive.nextMin != null ? z.keepalive.nextMin + 'm' : '—'}`.slice(0, 24);
  return { text, tone: healthTone(z) };
}

function panelData(zh) {
  const c = load();
  if (!lastSnap) {
    return {
      offline: true,
      errText: lastErr || (zh ? '尚未连上网关' : 'Gateway not connected'),
      cfgBase: c.baseUrl || '',
      hasKey: !!c.apiKey,
      hintText: zh
        ? '本插件读取豆包 Agent 网关（手机本地 OpenAI 网关 App）的诊断接口。请先安装并启动豆包 Agent；如 Key 不对可在 link-health.json 配置。'
        : 'This plugin reads diagnostics from the Doubao Agent local gateway app. Install & start it first.',
    };
  }
  const z = summarize(lastSnap);
  const ka = z.keepalive;
  const lines = [];
  if (z.auth > 0) lines.push(`鉴权失败 ${z.auth} 次（真掉登录才需要重登）`);
  if (z.risk > 0) lines.push(`风控 ${z.risk} 次（已自动换号/清 msToken）`);
  if (z.net > 0) lines.push(`网络抖动 ${z.net} 次（已短冷却重试）`);
  if (!lines.length) lines.push(zh ? '近期无失败记录 ✓' : 'No recent failures ✓');
  if (z.worst) lines.push(zh ? `健康度最低账号：${z.worst.id}（${z.worst.score} 分）` : `Lowest account: ${z.worst.id} (${z.worst.score})`);
  return {
    offline: false,
    okText: z.okRate == null ? '—' : z.okRate.toFixed(1) + '%',
    tone: healthTone(z),
    totalText: String(z.total),
    authText: String(z.auth),
    riskText: String(z.risk),
    netText: String(z.net),
    retryText: String(z.retry ?? '—'),
    alphaText: z.alpha != null ? Number(z.alpha).toFixed(2) : '—',
    accountsText: String(z.accounts),
    issueLines: lines,
    kaText: ka.enabled
      ? (zh ? `已开启 · 每 ${ka.intervalHours}h · ${ka.running ? '进行中' : (ka.nextMin != null ? `下次 ${ka.nextMin} 分钟后` : '待排程')}` : `on · ${ka.intervalHours}h`)
      : (zh ? '未开启' : 'off'),
    kaLastText: ka.lastRun || '—',
    atText: new Date(z.at).toLocaleString(zh ? 'zh-CN' : 'en-US'),
    hintText: zh
      ? '数据来自豆包 Agent 网关 /__admin/stability 与 /__admin/keepalive，60 秒内缓存。 okRate=(总尝试-失败)/总尝试。'
      : 'From gateway /__admin/stability & /__admin/keepalive, cached 60s.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    // 后台轮询（60 秒一次），拉到新数据推状态条
    ctx.dshGo.strip('link-health-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'chart', tone: s.tone }); } catch { /* ignore */ } };
      const tick = async () => {
        try { lastSnap = await pull(); lastErr = ''; } catch (e) { lastErr = String(e?.message || e).slice(0, 30); }
        push();
      };
      push();
      tick();
      const t = setInterval(tick, 60_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('link-health', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        if (!lastSnap) {
          return {
            type: 'stack',
            title: zh ? '链路健康' : 'Link Health',
            children: [
              { type: 'callout', text: { $: 'data.errText' }, tone: 'warn' },
              { type: 'keyValue', items: [
                { label: zh ? '网关地址' : 'Gateway', value: { $: 'data.cfgBase' } },
                { label: zh ? 'API Key' : 'API Key', value: { $: 'data.hasKey' } },
              ] },
              { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
              { type: 'actions', items: [{ label: zh ? '重新连接' : 'Reconnect', action: 'reconnect', icon: 'retry', style: 'primary' }] },
            ],
          };
        }
        return {
          type: 'stack',
          title: zh ? '链路健康' : 'Link Health',
          children: [
            { type: 'metric', label: zh ? '请求成功率' : 'Success rate', value: { $: 'data.okText' }, tone: { $: 'data.tone' }, caption: { $: 'data.atText' } },
            { type: 'keyValue', items: [
              { label: zh ? '总尝试' : 'Total tries', value: { $: 'data.totalText' } },
              { label: zh ? '鉴权失败' : 'Auth fails', value: { $: 'data.authText' } },
              { label: zh ? '风控' : 'Risk', value: { $: 'data.riskText' } },
              { label: zh ? '网络抖动' : 'Net fails', value: { $: 'data.netText' } },
              { label: zh ? '重试预算' : 'Retry budget', value: { $: 'data.retryText' } },
              { label: zh ? '学习率' : 'Learning rate', value: { $: 'data.alphaText' } },
              { label: zh ? '账号数' : 'Accounts', value: { $: 'data.accountsText' } },
            ] },
            { type: 'callout', text: { $: 'data.kaText' }, tone: 'info' },
            { type: 'list', title: zh ? '诊断与建议' : 'Diagnostics', items: { $: 'data.issueLines' } },
            { type: 'keyValue', items: [
              { label: zh ? '上次保活' : 'Last keepalive', value: { $: 'data.kaLastText' } },
            ] },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '立即刷新' : 'Refresh now', action: 'reconnect', icon: 'refresh', style: 'primary' },
            ] },
          ],
        };
      },
      actions: {
        reconnect: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          return {
            pending: { label: zh ? '正在连接网关…' : 'Connecting…', timeoutMs: 15_000 },
            result: async (signal) => {
              try {
                lastSnap = await pull(); lastErr = '';
                return { toast: zh ? '已连接，数据已刷新' : 'Connected & refreshed', type: 'refresh', id: 'link-health' };
              } catch (e) {
                lastErr = String(e?.message || e).slice(0, 40);
                return { toast: (zh ? '连接失败：' : 'Failed: ') + lastErr };
              }
            },
          };
        },
      },
    });
  });
}

export function activate() { load(); }
export function deactivate() { cfg = null; lastSnap = null; }
