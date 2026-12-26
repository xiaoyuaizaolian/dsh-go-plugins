// 分享卡片（Share Kit）—— 生成「我的 DSH Go 插件与推荐项目」分享文本
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-share-kit';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const PLUGINS_DIR = path.join(DSH_DIR, 'plugins');

function listPlugins() {
  const out = [];
  try {
    for (const d of fs.readdirSync(PLUGINS_DIR, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      try {
        const pkg = JSON.parse(fs.readFileSync(path.join(PLUGINS_DIR, d.name, 'package.json'), 'utf8'));
        if (pkg && pkg.name) out.push(String(pkg.name));
      } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  return out.slice(0, 30);
}

function shareText(zh) {
  const names = listPlugins();
  if (zh) {
    return [
      `我在 DSH Go 上装了 ${names.length} 个插件${names.length ? '：' + names.slice(0, 10).join('、') + (names.length > 10 ? ' 等' : '') : ''}。`,
      '',
      '推荐两个岚屿工作室的开源项目：',
      '1) 豆包 Agent：手机本地 OpenAI 兼容网关（23+ 模型、文件/画图/联网/局域网）',
      '   https://github.com/xiaoyuaizaolian/doubao-agent',
      '2) DSH Go 原生插件合集（分 3 期开源）：',
      '   https://github.com/xiaoyuaizaolian/dsh-go-plugins',
    ].join('\n');
  }
  return [
    `I use ${names.length} DSH Go plugins${names.length ? ': ' + names.slice(0, 10).join(', ') : ''}.`,
    '',
    'Two open-source projects by Lanyu Studio:',
    '1) Doubao Agent — local OpenAI-compatible gateway on phone: https://github.com/xiaoyuaizaolian/doubao-agent',
    '2) DSH Go plugin collection: https://github.com/xiaoyuaizaolian/dsh-go-plugins',
  ].join('\n');
}

function stripInfo(zh) {
  const n = listPlugins().length;
  return { text: zh ? `分享卡片 · ${n} 个插件` : `Share kit · ${n} plugins`, tone: 'info' };
}

function panelData(zh) {
  const n = listPlugins().length;
  return {
    countText: String(n),
    preview: shareText(zh),
    hintText: zh
      ? '只读取已安装插件的包名，生成一段分享文本；不联网、不上传。可复制后发到群里或评论区。'
      : 'Reads installed plugin names to compose a share text. No network.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('share-kit-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'share', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 300_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('share-kit', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '分享卡片' : 'Share Kit',
          children: [
            { type: 'metric', label: zh ? '已装插件' : 'Installed plugins', value: { $: 'data.countText' } },
            { type: 'text', text: { $: 'data.preview' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制分享文本' : 'Copy share text', action: 'copy-share', icon: 'copy', style: 'primary' },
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
        'copy-share': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          return { copy: shareText(zh), toast: zh ? '分享文本已复制' : 'Copied share text' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
