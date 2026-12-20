// B站追更 —— UP 主新投稿状态条 + 面板（公开接口，无 Key）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-bilibili-follow';
const DSH_GO = process.env.DSH_HOME ? path.join(process.env.DSH_HOME, 'dsh-go') : path.join(os.homedir(), '.dsh', 'dsh-go');
const CFG_FILE = path.join(DSH_GO, 'bilibili-follow.json');
const STATE_FILE = path.join(DSH_GO, 'bilibili-follow-state.json');

let latest = null;
let inflight = null;
const listeners = new Set();

function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
function writeJson(file, val) {
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(val, null, 2)); } catch { /* ignore */ }
}
function config() {
  const c = readJson(CFG_FILE, {}) || {};
  return {
    ups: Array.isArray(c.ups) ? c.ups : [],
    refreshMinutes: Math.max(1, Number(c.refreshMinutes) || 10),
    cookie: String(c.cookie || '').trim(),
  };
}
function state() {
  const s = readJson(STATE_FILE, {}) || {};
  if (!s.seen || typeof s.seen !== 'object') s.seen = {};
  return s;
}
function saveState(s) { writeJson(STATE_FILE, s); }
function fmtTime(sec) {
  const n = Number(sec);
  if (!n) return '';
  try { return new Date(n * 1000).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }); } catch { return ''; }
}
function fromDynamic(d) {
  const items = d?.data?.items || d?.data?.data?.items || d?.data?.data?.data?.items || [];
  for (const it of items) {
    const a = it?.modules?.module_dynamic?.major?.archive;
    if (a && a.bvid) {
      return { bvid: String(a.bvid), title: String(a.title || ''), pubdate: Number(a.pubdate || it?.modules?.module_author?.pub_ts || 0) || 0 };
    }
  }
  return null;
}
function headersFor(up, cookie) {
  const h = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36',
    Referer: `https://space.bilibili.com/${up.mid}/`,
    Accept: 'application/json, text/plain, */*',
  };
  if (cookie) h.Cookie = cookie;
  return h;
}
async function fetchLatest(up, cookie) {
  try {
    const r = await fetch(`https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space?host_mid=${encodeURIComponent(up.mid)}`, { headers: headersFor(up, cookie), signal: AbortSignal.timeout(15000) });
    if (r.ok) { const d = await r.json(); const v = fromDynamic(d); if (v) return v; }
  } catch { /* try arc */ }
  try {
    const r = await fetch(`https://api.bilibili.com/x/space/arc/search?mid=${encodeURIComponent(up.mid)}&pn=1&ps=5&order=pubdate`, { headers: headersFor(up, cookie), signal: AbortSignal.timeout(15000) });
    if (r.ok) {
      const d = await r.json();
      if (d?.code === 0) {
        const v = (d?.data?.list?.vlist || [])[0];
        if (v && v.bvid) return { bvid: String(v.bvid), title: String(v.title || ''), pubdate: Number(v.created || v.pubdate || 0) || 0 };
      }
    }
  } catch { /* fallthrough */ }
  throw new Error('B站接口读取失败（可能被限流，可在配置里加 cookie）');
}
function broadcast() {
  for (const fn of [...listeners]) {
    try { fn(); } catch { /* ignore */ }
  }
}
async function refreshData(force = false) {
  const c = config();
  const ttl = c.refreshMinutes * 60 * 1000;
  if (!force && latest && Date.now() - (latest.fetchedAt || 0) < ttl) return latest;
  if (inflight) return inflight;
  inflight = (async () => {
    const ups = c.ups.filter((u) => u && /^\d+$/.test(String(u.mid || ''))).slice(0, 20).map((u) => ({ mid: String(u.mid), name: String(u.name || u.mid).slice(0, 30) }));
    if (!ups.length) {
      latest = { configured: false, ups: [], newCount: 0, error: '', fetchedAt: Date.now() };
      broadcast();
      return latest;
    }
    const st = state();
    const seen = st.seen || {};
    let changed = false;
    const results = await Promise.all(ups.map(async (u) => {
      try {
        const v = await fetchLatest(u, c.cookie);
        const key = u.mid;
        let isNew = false;
        if (!Object.prototype.hasOwnProperty.call(seen, key)) { seen[key] = v.bvid; changed = true; }
        else isNew = String(seen[key]) !== v.bvid;
        return { mid: u.mid, name: u.name, bvid: v.bvid, title: v.title, pubdate: v.pubdate, isNew };
      } catch (e) {
        return { mid: u.mid, name: u.name, error: String(e?.message ?? e).slice(0, 120) };
      }
    }));
    if (changed) saveState({ ...st, seen });
    const newCount = results.filter((r) => r.isNew).length;
    latest = { configured: true, ups: results, newCount, error: results.every((r) => r.error) ? 'B站接口读取失败' : '', fetchedAt: Date.now() };
    broadcast();
    return latest;
  })();
  try { return await inflight; } finally { inflight = null; }
}
function stripInfo(d, zh) {
  if (!d) return { text: zh ? 'B站追更 读取中…' : 'Bilibili loading…', tone: 'info' };
  if (!d.configured) return { text: zh ? 'B站追更 未配置' : 'Bilibili: not configured', tone: 'warn' };
  if (d.error) return { text: zh ? 'B站追更 读取失败' : 'Bilibili: failed', tone: 'warn' };
  if (d.newCount > 0) return { text: (zh ? `B站追更 ${d.newCount} 条新` : `Bilibili ${d.newCount} new`).slice(0, 24), tone: 'good' };
  return { text: zh ? 'B站追更 暂无更新' : 'Bilibili: no update', tone: 'info' };
}
function panelData(d, zh) {
  if (!d) return { hint: zh ? '正在读取 B站动态…' : 'Loading Bilibili updates…', items: [], countText: '…', note: '' };
  if (!d.configured) {
    return {
      hint: zh ? `还没有配置 UP 主。编辑 ${CFG_FILE}，加入：{"ups":[{"mid":"2","name":"哔哩哔哩"}]}` : `No UP configured. Edit ${CFG_FILE} and add: {"ups":[{"mid":"2","name":"bilibili"}]}`,
      items: [], countText: zh ? '未配置' : 'Not configured', note: '',
    };
  }
  const items = d.ups.map((u) => {
    if (u.error) return { title: `${u.name} · 读取失败`, subtitle: u.error, tone: 'warn' };
    return {
      title: `${u.isNew ? '新 · ' : ''}${String(u.title || '（无标题）').replace(/\s+/g, ' ').slice(0, 60)}`,
      subtitle: `${u.name}${u.pubdate ? ` · ${fmtTime(u.pubdate)}` : ''}`,
      action: { id: 'open-url', args: { url: `https://www.bilibili.com/video/${u.bvid}` } },
    };
  });
  const hint = d.error
    ? (zh ? 'B站接口读取失败（可能被限流；可在配置里加 cookie，或稍后刷新）' : 'Bilibili API failed (rate limit? Add a cookie or refresh later)')
    : (d.newCount > 0
      ? (zh ? `有新投稿：${d.newCount} 条，点一条在浏览器打开` : `${d.newCount} new upload(s). Tap one to open in browser.`)
      : (zh ? '暂无新投稿；点一条视频可在浏览器打开' : 'No new uploads. Tap a video to open it.'));
  return { hint, items, countText: d.newCount > 0 ? (zh ? `${d.newCount} 条新` : `${d.newCount} new`) : (zh ? '0 条新' : '0 new'), note: '' };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('bili-strip', (scope, emit, caps) => {
      let alive = true;
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      const push = () => {
        if (!alive) return;
        const s = stripInfo(latest, zh);
        try { emit({ text: s.text, icon: 'bell', tone: s.tone }); } catch { /* ignore */ }
      };
      listeners.add(push);
      push();
      refreshData(false).catch(() => {});
      const t = setInterval(() => { refreshData(true).catch(() => {}); }, Math.max(1, config().refreshMinutes) * 60 * 1000);
      return () => { alive = false; listeners.delete(push); clearInterval(t); };
    });

    ctx.dshGo.panel('bili', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? 'B站追更' : 'Bilibili Follow',
          children: [
            { type: 'metric', label: zh ? '新投稿' : 'New uploads', value: { $: 'data.countText' } },
            { type: 'text', text: { $: 'data.hint' }, tone: 'muted' },
            { type: 'list', items: { $: 'data.items' } },
            {
              type: 'actions',
              items: [
                { label: zh ? '全部已读' : 'Mark all read', action: 'ack-all', icon: 'done' },
                { label: zh ? '刷新' : 'Refresh', action: 'refresh', icon: 'refresh' },
              ],
            },
          ],
        };
      },
      data: (scope, emit, caps) => {
        let alive = true;
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        const push = () => { if (alive) { try { emit(panelData(latest, zh)); } catch { /* ignore */ } } };
        listeners.add(push);
        push();
        refreshData(false).catch(() => {});
        const t = setInterval(() => { refreshData(true).catch(() => {}); }, Math.max(1, config().refreshMinutes) * 60 * 1000);
        return () => { alive = false; listeners.delete(push); clearInterval(t); };
      },
      actions: {
        'ack-all': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          if (!latest?.ups?.length) return { toast: zh ? '没有可标记的内容' : 'Nothing to mark' };
          const st = state(); const seen = st.seen || {};
          for (const u of latest.ups) { if (u.bvid) seen[u.mid] = u.bvid; }
          saveState({ ...st, seen });
          latest = { ...latest, ups: latest.ups.map((u) => ({ ...u, isNew: false })), newCount: 0 };
          broadcast();
          return { toast: zh ? '已全部标为已读' : 'Marked all as read' };
        },
        refresh: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          refreshData(true).catch(() => {});
          return { toast: zh ? '正在刷新…' : 'Refreshing…' };
        },
        'open-url': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const url = String(event?.value?.url || '');
          if (!/^https:\/\/(www\.)?bilibili\.com\//.test(url)) return { toast: zh ? '链接无效' : 'Invalid link' };
          return { link: url };
        },
      },
    });
  });
}
