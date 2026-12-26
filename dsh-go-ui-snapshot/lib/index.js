// 界面快照（UI Snapshot）—— 只读 ui.json，记录快照哈希与字段，便于排查/对照
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

export const name = 'dsh-go-ui-snapshot';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const UI_FILE = path.join(DSH_DIR, 'ui.json');
const SNAP_FILE = path.join(DSH_DIR, 'ui-snapshots.json');

function readUi() {
  try {
    const raw = fs.readFileSync(UI_FILE, 'utf8');
    const json = JSON.parse(raw);
    const keys = json && typeof json === 'object' ? Object.keys(json) : [];
    return { raw, json, keys };
  } catch { return null; }
}
function hashOf(raw) { return crypto.createHash('sha256').update(raw).digest('hex'); }

function loadSnaps() {
  try {
    const raw = JSON.parse(fs.readFileSync(SNAP_FILE, 'utf8'));
    if (Array.isArray(raw)) return raw;
  } catch { /* ignore */ }
  return [];
}
function saveSnaps(list) {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(SNAP_FILE, JSON.stringify(list.slice(-10))); } catch { /* ignore */ }
}

function summary(zh) {
  const ui = readUi();
  if (!ui) return { has: false, text: zh ? 'ui.json 不存在（默认布局）' : 'ui.json missing', hash: '', size: 0, keyCount: 0 };
  const h = hashOf(ui.raw);
  return {
    has: true,
    hash: h.slice(0, 12),
    fullHash: h,
    size: Buffer.byteLength(ui.raw, 'utf8'),
    keyCount: ui.keys.length,
    topKeys: ui.keys.slice(0, 8),
    text: zh ? `ui.json ${ui.keys.length} 个顶层字段` : `ui.json ${ui.keys.length} top keys`,
  };
}

function stripInfo(zh) {
  const s = summary(zh);
  const n = loadSnaps().length;
  return {
    text: zh ? `界面快照 ${n} 份${s.has ? ' · ' + s.hash.slice(0, 6) : ''}` : `UI snapshot ${n} · ${s.has ? s.hash.slice(0, 6) : 'n/a'}`,
    tone: s.has ? 'info' : 'warn',
  };
}

function panelData(zh) {
  const s = summary(zh);
  const snaps = loadSnaps().slice(-10).reverse().map(x => ({
    label: `${x.hash.slice(0, 10)} · ${x.size}B`,
    subtitle: new Date(x.at).toLocaleString(zh ? 'zh-CN' : 'en-US'),
    trailing: `${x.keyCount} 字段`,
    tone: 'info',
  }));
  return {
    hasText: s.has ? (zh ? `有 · ${s.hash}` : `yes · ${s.hash}`) : (zh ? '无' : 'no'),
    sizeText: s.has ? `${s.size} B` : '—',
    keysText: s.has ? String(s.keyCount) : '—',
    snapCountText: String(snaps.length),
    snaps: snaps.length ? snaps : [{ label: zh ? '还没有快照，点「保存快照」' : 'No snapshots yet', tone: 'muted' }],
    hintText: zh
      ? '只读取 ui.json 的哈希、大小与顶层字段名，不保存字段内容；快照仅留最近 10 份。排查问题或改配置前先存一份，方便对比。'
      : 'Only hashes, size and top-level keys are stored; keeps last 10 snapshots. Never edits ui.json.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('ui-snapshot-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'camera', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 180_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('ui-snapshot', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '界面快照' : 'UI Snapshot',
          children: [
            { type: 'metric', label: zh ? '当前 ui.json' : 'Current ui.json', value: { $: 'data.hasText' }, caption: { $: 'data.sizeText' } },
            { type: 'keyValue', items: [
              { label: zh ? '顶层字段数' : 'Top-level keys', value: { $: 'data.keysText' } },
              { label: zh ? '快照数' : 'Snapshots', value: { $: 'data.snapCountText' } },
            ] },
            { type: 'list', title: zh ? '最近快照' : 'Recent snapshots', items: { $: 'data.snaps' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '保存快照' : 'Save snapshot', action: 'save-snap', icon: 'save', style: 'primary' },
              { label: zh ? '复制摘要' : 'Copy summary', action: 'copy-summary', icon: 'copy' },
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
        'save-snap': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const s = summary(zh);
          if (!s.has) return { toast: zh ? 'ui.json 不存在，无可保存' : 'No ui.json to save' };
          const list = loadSnaps();
          list.push({ at: Date.now(), hash: s.fullHash, size: s.size, keyCount: s.keyCount });
          saveSnaps(list);
          return { toast: zh ? `已保存快照 ${s.hash}` : `Saved ${s.hash}`, type: 'refresh', id: 'ui-snapshot' };
        },
        'copy-summary': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const s = summary(zh);
          if (!s.has) return { toast: zh ? 'ui.json 不存在' : 'No ui.json' };
          return { copy: `ui.json 摘要：hash=${s.fullHash} size=${s.size}B keys=${s.keyCount}（快照只读，未改配置）`, toast: zh ? '摘要已复制' : 'Summary copied' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
