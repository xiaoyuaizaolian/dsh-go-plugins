// 座位体检（Seat Doctor）—— 扫描 dsh-go 界面座位占用情况，检测冲突与闲置
//
// 数据来源（全部只读、本机）：
//  - $DSH_HOME/dsh-go/plugins/        已安装插件目录（读其 package.json 的 dshGo.contributes）
//  - $DSH_HOME/dsh-go/ui.json         界面配置（顶栏/胶囊/隐藏元素等）
//
// 体检项：
//  1) 座位冲突：不同插件使用相同 strip id / panel id
//  2) 名字冲突：多个插件注册同名工具/胶囊（按 title 判断）
//  3) 座位占用分布：输入框状态条(composer.strip)、面板(panels)各占多少
//  4) 疑似重复功能：title 相近的插件（同关键词命中率）
//  5) 配置异常：ui.json 引用了不存在的 panel id
//
// 本插件只读不改，不做任何禁用/修改操作，报告仅供参考。

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-seat-doctor';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const PLUGINS_DIR = path.join(DSH_DIR, 'plugins');
const UI_FILE = path.join(DSH_DIR, 'ui.json');
const CACHE_FILE = path.join(DSH_DIR, 'seat-doctor-cache.json');

let cached = null;        // 最近一次体检结果
let cachedAt = 0;

// ---------- 数据收集 ----------

function readJsonSafe(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

// 从插件目录收集所有 package.json 的 dshGo.contributes
function collectInstalled() {
  const out = [];
  let dirs = [];
  try { dirs = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true }).filter(d => d.isDirectory()); } catch { return out; }
  for (const d of dirs) {
    const pkg = readJsonSafe(path.join(PLUGINS_DIR, d.name, 'package.json'));
    if (!pkg || !pkg.dshGo) continue;
    const c = pkg.dshGo.contributes || {};
    const strips = Array.isArray(c['composer.strip']) ? c['composer.strip'] : [];
    const panels = Array.isArray(c.panels) ? c.panels : [];
    out.push({
      pkg: pkg.name || d.name,
      version: pkg.version || '',
      title: (pkg.dshGo.title && (pkg.dshGo.title.zh || pkg.dshGo.title.en)) || pkg.name,
      icon: pkg.dshGo.icon || '',
      strips: strips.map(s => ({ id: s.id, panel: s.panel, icon: s.icon || '' })),
      panels: panels.map(p => ({ id: p.id, title: (p.title && (p.title.zh || p.title.en)) || p.id, placement: p.placement || [] })),
    });
  }
  return out;
}

// 从 ui.json 收集界面配置引用
function collectUi() {
  const ui = readJsonSafe(UI_FILE);
  if (!ui || typeof ui !== 'object') return { exists: false, refs: [], hidden: [] };
  const refs = [];
  const walk = (node, where) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(x => walk(x, where)); return; }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'panel' && typeof v === 'string') refs.push({ where, id: v });
      else if (k === 'id' && typeof v === 'string' && /panel|strip|seat/i.test(where)) refs.push({ where, id: v });
      else if (v && typeof v === 'object') walk(v, where || k);
    }
  };
  walk(ui, 'ui');
  const hidden = Array.isArray(ui.hide) ? ui.hide.filter(x => typeof x === 'string') : [];
  return { exists: true, refs, hidden };
}

// ---------- 体检逻辑 ----------

function runScan() {
  const installed = collectInstalled();
  const ui = collectUi();

  // 1) strip id 冲突
  const stripMap = new Map();   // id -> [pkg]
  for (const p of installed) for (const s of p.strips) {
    if (!stripMap.has(s.id)) stripMap.set(s.id, []);
    stripMap.get(s.id).push(p.pkg);
  }
  const stripConflicts = [...stripMap.entries()]
    .filter(([, owners]) => owners.length > 1)
    .map(([id, owners]) => ({ id, owners }));

  // 2) panel id 冲突
  const panelMap = new Map();
  for (const p of installed) for (const pn of p.panels) {
    if (!panelMap.has(pn.id)) panelMap.set(pn.id, []);
    panelMap.get(pn.id).push(p.pkg);
  }
  const panelConflicts = [...panelMap.entries()]
    .filter(([, owners]) => owners.length > 1)
    .map(([id, owners]) => ({ id, owners }));

  // 3) 疑似重复功能（title 关键词重叠，只按常见核心词粗判，不做 NLP）
  const STOP = new Set(['dsh', 'go', 'pro', 'plugin', 'plus', 'lite', '增强', '工具', '面板']);
  const keywordOf = (t) => String(t || '').toLowerCase().split(/[\s：:·—\-_/()（）]+/).filter(w => w.length >= 2 && !STOP.has(w));
  const dupPairs = [];
  for (let i = 0; i < installed.length; i++) {
    for (let j = i + 1; j < installed.length; j++) {
      const a = new Set(keywordOf(installed[i].title));
      const b = keywordOf(installed[j].title);
      const hit = b.filter(w => a.has(w));
      if (hit.length >= 1) dupPairs.push({ a: installed[i].pkg, b: installed[j].pkg, keyword: hit[0] });
    }
  }

  // 4) ui.json 引用了不存在的 panel
  const knownPanels = new Set([...panelMap.keys()]);
  const danglingRefs = ui.refs
    .filter(r => r.id && !knownPanels.has(r.id) && !/^(home|settings|about|logs|features)$/i.test(r.id))
    .map(r => ({ where: r.where, id: r.id }));

  // 5) 闲置 strip（注册了但 ui.json 里被隐藏）
  const hiddenSet = new Set(ui.hidden);
  const hiddenStrips = [];
  for (const p of installed) for (const s of p.strips) {
    if (hiddenSet.has(s.id) || hiddenSet.has(p.pkg)) hiddenStrips.push({ pkg: p.pkg, id: s.id });
  }

  // 6) 占用分布
  const distribution = {
    plugins: installed.length,
    strips: installed.reduce((n, p) => n + p.strips.length, 0),
    panels: installed.reduce((n, p) => n + p.panels.length, 0),
  };

  // 评分：越少冲突越高（0-100）
  const issues = stripConflicts.length + panelConflicts.length + danglingRefs.length;
  const dupScore = Math.min(dupPairs.length * 3, 20);
  const score = Math.max(0, Math.min(100, 100 - issues * 15 - dupScore));

  const result = {
    at: Date.now(),
    installed,
    uiExists: ui.exists,
    distribution,
    stripConflicts,
    panelConflicts,
    dupPairs: dupPairs.slice(0, 12),
    danglingRefs: danglingRefs.slice(0, 12),
    hiddenStrips: hiddenStrips.slice(0, 12),
    score,
  };

  cached = result; cachedAt = Date.now();
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(CACHE_FILE, JSON.stringify(result)); } catch { /* ignore */ }
  return result;
}

function ensureFresh(maxAgeMs = 60_000) {
  if (cached && Date.now() - cachedAt < maxAgeMs) return cached;
  return runScan();
}

// ---------- 展示 ----------

function zhText(caps) { return !String(caps?.locale || 'zh').startsWith('en'); }

function stripInfo(zh) {
  const r = ensureFresh();
  const issues = r.stripConflicts.length + r.panelConflicts.length + r.danglingRefs.length;
  const tone = issues === 0 ? 'good' : issues <= 2 ? 'warn' : 'bad';
  const text = zh
    ? (issues === 0 ? `座位体检 ✓ ${r.distribution.plugins}插件` : `座位体检 ⚠ ${issues} 项冲突`)
    : (issues === 0 ? `Seats OK · ${r.distribution.plugins} plugins` : `Seats ⚠ ${issues} conflicts`);
  return { text, tone };
}

function panelData(zh) {
  const r = ensureFresh();
  const issues = r.stripConflicts.length + r.panelConflicts.length + r.danglingRefs.length;
  const d = r.distribution;
  const items = [];

  // 冲突明细
  for (const c of r.stripConflicts.slice(0, 5)) {
    items.push({ label: zh ? `状态条冲突：${c.id}` : `Strip conflict: ${c.id}`, value: c.owners.join(' / ') });
  }
  for (const c of r.panelConflicts.slice(0, 5)) {
    items.push({ label: zh ? `面板冲突：${c.id}` : `Panel conflict: ${c.id}`, value: c.owners.join(' / ') });
  }
  for (const ref of r.danglingRefs.slice(0, 5)) {
    items.push({ label: zh ? `ui.json 引用不存在面板：${ref.id}` : `ui.json refs missing panel: ${ref.id}`, value: ref.where });
  }
  if (!items.length) items.push({ label: zh ? '未发现冲突' : 'No conflicts found', value: zh ? '干净 ✓' : 'Clean ✓' });

  // 疑似重复
  const dupLines = r.dupPairs.slice(0, 6).map(x => (zh
    ? `${x.a} ↔ ${x.b}（关键词「${x.keyword}」）`
    : `${x.a} ↔ ${x.b} ("${x.keyword}")`));

  return {
    score: String(r.score),
    scoreTone: r.score >= 90 ? 'good' : r.score >= 70 ? 'warn' : 'bad',
    plugins: String(d.plugins),
    strips: String(d.strips),
    panels: String(d.panels),
    issuesText: zh ? `${issues} 项` : `${issues}`,
    conflictItems: items,
    dupCountText: zh ? `${r.dupPairs.length} 组疑似重复` : `${r.dupPairs.length} near-duplicates`,
    dupLines,
    uiText: r.uiExists
      ? (zh ? 'ui.json：已读取' : 'ui.json: read')
      : (zh ? 'ui.json：不存在（使用默认布局）' : 'ui.json: not found (default layout)'),
    atText: new Date(r.at).toLocaleString(zh ? 'zh-CN' : 'en-US'),
    hintText: zh
      ? '本插件只读扫描，不会修改或禁用任何插件。冲突指不同插件占用同一座位 id；疑似重复按标题关键词粗判，仅供人工参考。'
      : 'Read-only scan; it never disables or modifies plugins. Conflicts = two plugins claiming the same seat id. Near-duplicates are keyword-based, for reference only.',
    tone: issues === 0 ? 'good' : issues <= 2 ? 'warn' : 'bad',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('seat-doctor-strip', (scope, emit, caps) => {
      let alive = true;
      const zh = zhText(caps);
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'stethoscope', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 60_000);   // 状态条一分钟刷一次即可
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('seat-doctor', {
      view: (scope, caps) => {
        const zh = zhText(caps);
        return {
          type: 'stack',
          title: zh ? '座位体检' : 'Seat Doctor',
          children: [
            { type: 'metric', label: zh ? '健康分' : 'Health score', value: { $: 'data.score' }, tone: { $: 'data.scoreTone' }, caption: { $: 'data.atText' } },
            { type: 'keyValue', items: [
              { label: zh ? '已安装插件' : 'Plugins', value: { $: 'data.plugins' } },
              { label: zh ? '状态条座位' : 'Strip seats', value: { $: 'data.strips' } },
              { label: zh ? '面板座位' : 'Panel seats', value: { $: 'data.panels' } },
              { label: zh ? '发现问题' : 'Issues', value: { $: 'data.issuesText' } },
            ] },
            { type: 'text', text: { $: 'data.uiText' }, tone: 'muted' },
            {
              type: 'list',
              title: zh ? '冲突与异常' : 'Conflicts & anomalies',
              items: { $: 'data.conflictItems' },
            },
            { type: 'text', text: { $: 'data.dupCountText' }, tone: 'muted' },
            { type: 'list', title: zh ? '疑似重复功能（参考）' : 'Near-duplicates (reference)', items: { $: 'data.dupLines' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            {
              type: 'actions',
              items: [
                { label: zh ? '重新体检' : 'Rescan', action: 'rescan', icon: 'refresh', style: 'primary' },
              ],
            },
          ],
        };
      },
      data: (scope, emit, caps) => {
        let alive = true;
        const zh = zhText(caps);
        const push = () => { if (alive) { try { emit(panelData(zh)); } catch { /* ignore */ } } };
        push();
        return () => { alive = false; };
      },
      actions: {
        rescan: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          runScan();
          return { toast: zh ? '已重新体检' : 'Rescanned' };
        },
      },
    });
  });
}

export function activate() { /* 只读插件，无需后台任务 */ }
export function deactivate() { cached = null; cachedAt = 0; }
