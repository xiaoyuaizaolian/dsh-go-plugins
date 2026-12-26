// 发布体检（Release Lint）—— 扫描已装插件包质量，给分数与修复建议
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-release-lint';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const PLUGINS_DIR = path.join(DSH_DIR, 'plugins');
const BAD_FILES = ['config.json', 'auth.json', '.env', 'cookie.txt'];

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
function exists(f) { try { return fs.existsSync(f); } catch { return false; } }

function lintOne(dirName) {
  const dir = path.join(PLUGINS_DIR, dirName);
  const pkg = readJson(path.join(dir, 'package.json'));
  const issues = [];
  if (!pkg) return { name: dirName, score: 0, issues: ['package.json 缺失或无法解析'] };
  if (!pkg.name) issues.push('缺少 name');
  if (!pkg.version) issues.push('缺少 version');
  else if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) issues.push('version 不是精确 SemVer');
  if (!pkg.license) issues.push('缺少 license');
  if (!pkg.description) issues.push('缺少 description');
  if (!pkg.main || !exists(path.join(dir, pkg.main))) issues.push('入口 main 文件不存在');
  if (!(pkg.dsh && pkg.dsh.bundle && pkg.dsh.bundle.patch)) issues.push('缺少 dsh.bundle.patch');
  if (!pkg.engines || !pkg.engines.dsh) issues.push('缺少 engines.dsh');
  const readme = path.join(dir, 'README.md');
  if (!exists(readme)) issues.push('缺少 README.md');
  else {
    let t = '';
    try { t = fs.readFileSync(readme, 'utf8'); } catch { /* ignore */ }
    if (!t.includes('dsh plugin --profile web add')) issues.push('README 缺安装命令');
  }
  for (const b of BAD_FILES) if (exists(path.join(dir, b))) issues.push('存在敏感文件 ' + b);
  if (pkg.dshGo && !pkg.dshGo.title) issues.push('dshGo 缺 title');
  return { name: dirName, score: Math.max(0, 100 - issues.length * 10), issues };
}

function scan() {
  const items = [];
  let dirs = [];
  try {
    dirs = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
  } catch { return { items: [], total: 0, avg: 100 }; }
  for (const d of dirs) items.push(lintOne(d));
  const avg = items.length ? Math.round(items.reduce((s, x) => s + x.score, 0) / items.length) : 100;
  return { items, total: items.length, avg };
}

function stripInfo(zh) {
  const r = scan();
  const bad = r.items.filter(x => x.score < 100).length;
  return {
    text: zh
      ? (r.total ? `发布体检 ${r.avg}分${bad ? ` · ${bad}个待修` : ''}` : '发布体检 · 无插件')
      : (r.total ? `Lint ${r.avg}${bad ? ` · ${bad} to fix` : ''}` : 'Lint · no plugins'),
    tone: bad === 0 ? 'good' : bad <= 2 ? 'warn' : 'bad',
  };
}

function panelData(zh) {
  const r = scan();
  const badItems = r.items.filter(x => x.score < 100).sort((a, b) => a.score - b.score);
  const listItems = badItems.slice(0, 8).map(x => ({
    label: `${x.name} · ${x.score} 分`,
    subtitle: x.issues.slice(0, 2).join('；'),
    trailing: `${x.issues.length} 项`,
    tone: x.score >= 80 ? 'warn' : 'bad',
  }));
  if (!listItems.length) listItems.push({ label: zh ? '全部插件包体检通过 ✓' : 'All plugin packages pass ✓', tone: 'good' });
  return {
    avgText: String(r.avg),
    avgTone: r.avg >= 95 ? 'good' : r.avg >= 80 ? 'warn' : 'bad',
    totalText: String(r.total),
    badText: String(badItems.length),
    listTitle: zh ? '待修插件' : 'Plugins to fix',
    listItems,
    hintText: zh
      ? '体检项：必备字段、entry、dsh.bundle.patch、engines.dsh、README 安装命令、敏感文件、dshGo.title。评分=100-问题×10。只读扫描，不修改任何插件。'
      : 'Checks required fields, entry, bundle patch, engines, README install cmd, sensitive files. Read-only.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('release-lint-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'check', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 120_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('release-lint', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '发布体检' : 'Release Lint',
          children: [
            { type: 'metric', label: zh ? '平均分' : 'Average score', value: { $: 'data.avgText' }, tone: { $: 'data.avgTone' } },
            { type: 'keyValue', items: [
              { label: zh ? '已装插件' : 'Plugins', value: { $: 'data.totalText' } },
              { label: zh ? '待修插件' : 'To fix', value: { $: 'data.badText' } },
            ] },
            { type: 'list', title: { $: 'data.listTitle' }, items: { $: 'data.listItems' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '重新扫描' : 'Rescan', action: 'rescan', icon: 'refresh', style: 'primary' },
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
          const r = scan();
          return { toast: zh ? `扫描完成：${r.total} 个插件` : `Scanned ${r.total} plugins`, type: 'refresh', id: 'release-lint' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
