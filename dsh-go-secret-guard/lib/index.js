// 密钥体检（Secret Guard）—— 扫描本机 dsh-go 数据文件是否误存敏感串，只报位置不回显
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-secret-guard';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');

const PATTERNS = [
  { kind: 'sk- 密钥', re: /sk-[A-Za-z0-9_-]{16,}/ },
  { kind: 'Bearer 令牌', re: /Bearer\s+[A-Za-z0-9._-]{20,}/ },
  { kind: 'sessionid', re: /sessionid=[A-Za-z0-9%._-]{20,}/i },
  { kind: 'api_key 字段', re: /"(?:api[_-]?key|token|secret)"\s*:\s*"[^"]{12,}"/i },
];

function scan() {
  const findings = [];
  let files = [];
  try {
    files = fs.readdirSync(DSH_DIR, { withFileTypes: true }).filter(d => d.isFile()).map(d => d.name);
  } catch { return findings; }
  for (const f of files) {
    let text = '';
    try {
      const st = fs.statSync(path.join(DSH_DIR, f));
      if (st.size > 512 * 1024) continue;
      text = fs.readFileSync(path.join(DSH_DIR, f), 'utf8');
    } catch { continue; }
    for (const p of PATTERNS) {
      if (p.re.test(text)) findings.push({ file: f, kind: p.kind });
    }
  }
  return findings;
}

function stripInfo(zh) {
  const f = scan();
  return {
    text: zh ? (f.length ? `密钥体检 · ${f.length} 处可疑` : '密钥体检 · 干净 ✓') : (f.length ? `Secrets · ${f.length} found` : 'Secrets · clean ✓'),
    tone: f.length ? 'warn' : 'good',
  };
}

function panelData(zh) {
  const f = scan();
  const items = f.slice(0, 10).map(x => ({
    label: `${x.file}`,
    subtitle: zh ? `疑似：${x.kind}（值已隐藏）` : `possible ${x.kind} (value hidden)`,
    tone: 'warn',
  }));
  if (!items.length) items.push({ label: zh ? '未发现疑似密钥 ✓' : 'No secrets found ✓', tone: 'good' });
  return {
    countText: String(f.length),
    tone: f.length ? 'warn' : 'good',
    items,
    hintText: zh
      ? '只扫描 $DSH_HOME/dsh-go 顶层文件（<512KB），匹配 sk-、Bearer、sessionid、api_key 字段样式；只显示文件名与类型，不显示值，不联网。发现后请打开对应文件手动清理。'
      : 'Scans top-level dsh-go files for key-like patterns; shows file + kind only, never the value.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('secret-guard-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'warning', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 300_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('secret-guard', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '密钥体检' : 'Secret Guard',
          children: [
            { type: 'metric', label: zh ? '可疑位置' : 'Possible secrets', value: { $: 'data.countText' }, tone: { $: 'data.tone' } },
            { type: 'list', title: zh ? '发现（值已隐藏）' : 'Findings (values hidden)', items: { $: 'data.items' } },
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
          const f = scan();
          return { toast: zh ? `扫描完成：${f.length} 处可疑` : `Scanned: ${f.length} findings`, type: 'refresh', id: 'secret-guard' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
