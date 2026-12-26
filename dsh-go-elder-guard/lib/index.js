// 长辈守护（Elder Guard）—— 长辈模式配套的防骗与守护清单
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-elder-guard';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const ELDER_FILE = path.join(DSH_DIR, 'elder-mode.json');

function readElder() {
  try {
    const raw = JSON.parse(fs.readFileSync(ELDER_FILE, 'utf8'));
    if (raw && typeof raw === 'object') return raw;
  } catch { /* ignore */ }
  return null;
}

function guardLines(zh) {
  return zh
    ? [
        '① 验证码、密码、银行卡号，任何陌生人要都不给',
        '② 转账 / 付款前，先给子女打个电话确认',
        '③ 陌生链接不点，只看自己认识的人发来的',
        '④ 遇到「中奖」「退款」「安全账户」，一律是骗局',
        '⑤ 拿不准的事，直接问 AI：「这样做安全吗？」',
      ]
    : [
        '1. Never share OTPs, passwords or bank numbers with strangers',
        '2. Call family before any transfer or payment',
        '3. Do not tap links from strangers',
        '4. "Prize", "refund", "safe account" = scam',
        '5. When unsure, ask the AI: "Is this safe?"',
      ];
}

function stripInfo(zh) {
  const e = readElder();
  return {
    text: zh
      ? (e ? `长辈守护 · ${e.targetName || '长辈'}` : '长辈守护 · 待配置')
      : (e ? 'Elder guard · on' : 'Elder guard · set up'),
    tone: e ? 'good' : 'info',
  };
}

function panelData(zh) {
  const e = readElder();
  const lines = guardLines(zh);
  return {
    hasElder: !!e,
    targetText: e?.targetName || (zh ? '未设置' : 'not set'),
    statusText: e
      ? (zh ? '已配置长辈模式' : 'Elder mode configured')
      : (zh ? '未配置（装 dsh-go-elder-mode 并点一次）' : 'Not set up yet'),
    items: lines.map(l => ({ label: l, tone: 'info' })),
    cardText: zh
      ? `【给长辈的安全提示卡】\n${lines.join('\n')}\n\n遇到拿不准的事，问 AI 或打给家人。`
      : `[Safety card]\n${lines.join('\n')}`,
    hintText: zh
      ? '读取 dsh-go-elder-mode 的配置（若已装）；本插件负责把你的守护要点整理成一张可复制的卡片，不替代真实防骗教育。'
      : 'Reads elder-mode.json when present; produces a copyable safety card. Not a substitute for real anti-fraud advice.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('elder-guard-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'heart', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 180_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('elder-guard', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '长辈守护' : 'Elder Guard',
          children: [
            { type: 'metric', label: zh ? '守护对象' : 'Protected', value: { $: 'data.targetText' }, caption: { $: 'data.statusText' } },
            { type: 'list', title: zh ? '守护要点' : 'Guard rules', items: { $: 'data.items' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制提示卡' : 'Copy safety card', action: 'copy-card', icon: 'copy', style: 'primary' },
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
        'copy-card': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const d = panelData(zh);
          return { copy: d.cardText, toast: zh ? '安全提示卡已复制' : 'Safety card copied' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
