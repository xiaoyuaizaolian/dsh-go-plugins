// 插件体检（Plugin Health）—— 检查已装插件的包完整性与重复安装
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-plugin-health';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const PLUGINS_DIR = path.join(DSH_DIR, 'plugins');

function exists(f) { try { return fs.existsSync(f); } catch { return false; } }
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }

function checkAll() {
  const list = [];
  let dirs = [];
  try { dirs = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch { return { items: [], score: 100 }; }
  const nameCount = new Map();
  for (const d of dirs) {
    const dir = path.join(PLUGINS_DIR, d);
    const pkg = readJson(path.join(dir, 'package.json'));
    if (!pkg) { list.push({ dir: d, score: 0, issues: ['package.json 无法解析'], name: d }); continue; }
    const issues = [];
    if (!pkg.name) issues.push('缺 name');
    if (!pkg.version) issues.push('缺 version');
    else if (!/^\d+\.\d+\.\d+$/.test(String(pkg.version))) issues.push('version 非 SemVer');
    if (pkg.name && pkg.name !== d) issues.push('目录名与包名不一致');
    const mainFile = pkg.main ? path.join(dir, pkg.main) : '';
    if (pkg.main && !exists(mainFile)) issues.push(`入口 ${pkg.main} 不存在`);
    if (!(pkg.dsh && pkg.dsh.bundle && pkg.dsh.bundle.patch)) issues.push('缺 dsh.bundle.patch');
    if (!pkg.dshGo) issues.push('缺 dshGo 清单');
    if (pkg.name) nameCount.set(pkg.name, (nameCount.get(pkg.name) || 0) + 1);
    list.push({ dir: d, name: pkg.name || d, score: Math.max(0, 100 - issues.length * 10), issues });
  }
  for (const it of list) {
    if (it.name && (nameCount.get(it.name) || 0) > 1) {
      it.issues.push('重复安装（同名包）');
      it.score = Math.max(0, it.score - 20);
    }
  }
  const score = list.length ? Math.round(list.reduce((s, x) => s + x.score, 0) / list.length) : 100;
  return { items: list, score };
}

function stripInfo(zh) {
  const r = checkAll();
  const bad = r.items.filter(x => x.issues.length).length;
  return {
    text: zh
      ? `插件体检 ${r.score}分${bad ? ` · ${bad}异常` : ''}`
      : `Health ${r.score}${bad ? ` · ${bad} issues` : ''}`,
    tone: bad === 0 ? 'good' : bad <= 2 ? 'warn' : 'bad',
  };
}

function panelData(zh) {
  const r = checkAll();
  const bad = r.items.filter(x => x.issues.length).sort((a, b) => a.score - b.score);
  const items = bad.slice(0, 10).map(x => ({
    label: `${x.name} · ${x.score}分`,
    subtitle: x.issues.slice(0, 2).join('；'),
    trailing: `${x.issues.length} 项`,
    tone: x.score < 50 ? 'bad' : 'warn',
  }));
  if (!items.length) items.push({ label: zh ? '全部插件健康 ✓' : 'All plugins healthy ✓', tone: 'good' });
  return {
    scoreText: String(r.score),
    tone: r.score >= 95 ? 'good' : r.score >= 75 ? 'warn' : 'bad',
    totalText: String(r.items.length),
    badText: String(bad.length),
    items,
    hintText: zh
      ? '检查项：package.json 可解析、name/version、入口文件存在、dsh.bundle.patch、dshGo 清单、目录名一致、重复安装。只读不修。'
      : 'Checks parseable package.json, name/version, entry file, bundle patch, dshGo manifest, name match, duplicates. Read-only.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('plugin-health-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'puzzle', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 120_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('plugin-health', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '插件体检' : 'Plugin Health',
          children: [
            { type: 'metric', label: zh ? '健康分' : 'Health score', value: { $: 'data.scoreText' }, tone: { $: 'data.tone' } },
            { type: 'keyValue', items: [
              { label: zh ? '插件数' : 'Plugins', value: { $: 'data.totalText' } },
              { label: zh ? '异常数' : 'With issues', value: { $: 'data.badText' } },
            ] },
            { type: 'list', title: zh ? '异常插件' : 'Issues', items: { $: 'data.items' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '重新体检' : 'Rescan', action: 'rescan', icon: 'refresh', style: 'primary' },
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
        rescan: (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const r = checkAll();
          return { toast: zh ? `体检完成：${r.items.length} 个插件` : `Health scanned ${r.items.length} plugins`, type: 'refresh', id: 'plugin-health' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
