// 长辈模式（Elder Mode）—— 一键生成适合长辈的场景包
//
// 设计原则：插件不擅自改 ui.json（那是用户自己配的），而是生成一份
// 「系统设置清单 + 对话开场提示词 + 朗读习惯」，用户一键复制照做/粘贴使用。
//
// 三个一键：
//  1) 复制「系统设置清单」：字号调大、对比度、朗读开关……按 dsh-go-ui 能力逐条列出
//  2) 复制「长辈开场提示词」：让 AI 用大白话、短句、一步一步说
//  3) 复制「子女代配置说明」：发给子女照着帮长辈调
//
// 本机存储一份开关记忆（elder-mode.json），记录是否已生成过。

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const name = 'dsh-go-elder-mode';

const DSH_DIR = process.env.DSH_HOME
  ? path.join(process.env.DSH_HOME, 'dsh-go')
  : path.join(os.homedir(), '.dsh', 'dsh-go');
const FILE = path.join(DSH_DIR, 'elder-mode.json');

let state = { generatedAt: 0, targetName: '' };

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (raw && typeof raw === 'object') state = { ...state, ...raw };
  } catch { /* ignore */ }
  return state;
}
function save() {
  try { fs.mkdirSync(DSH_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(state)); } catch { /* ignore */ }
}

const SETTINGS_LIST = [
  '① 字号调大：dsh-go「设置」→ 主题 → 字号，选「特大」',
  '② 界面简洁：设置 → 隐藏元素，把不用的顶栏按钮/胶囊隐藏（只留对话与语音）',
  '③ 朗读：装一个 TTS/朗读类插件（插件市场搜「朗读」），每次回复自动念出来',
  '④ 对比度：系统设置里开「深色/高对比」主题（设置 → 主题）',
  '⑤ 去广告降噪：关掉非必要的通知与提醒类插件',
  '⑥ 快捷入口：桌面长按 dsh-go 图标，把「新对话」固定到桌面',
];

const ELDER_PROMPT = `从现在开始，请用「长辈模式」跟我说话：
1. 全部用大白话，不用专业词，不用英文；
2. 每次回复不超过 5 句话，一句一个意思；
3. 先给结论，再说怎么做，一步一步编号说；
4. 重要的事（钱、药、验证码、陌生人）要先提醒我小心；
5. 我问不懂得地方，主动问我一句「是想问什么意思吗」。
请先回我一句「好，我记住了」，然后等我提问。`;

const FAMILY_GUIDE = `【给子女：帮长辈把 AI 调成长辈模式】
1. 手机装好 dsh-go，登录模型账号；
2. 打开「设置 → 主题」，字号选「特大」，开深色或高对比；
3. 在插件市场装一个「朗读」插件，让每条回复自动念出来；
4. 打开本插件（长辈模式），点「复制长辈提示词」，粘贴到长辈的对话里发一次；
5. 长按 dsh-go 图标，把「新对话」固定到桌面，长辈点这一个图标就够；
6. 把不用的插件都停用，输入框上方只留 1–2 个胶囊。
7. 验证：让长辈问一句「明天天气怎么样」，看回复是否是短句大字、并自动朗读。`;

function stripInfo(zh) {
  const s = load();
  const on = s.generatedAt > 0;
  return { text: zh ? (on ? '长辈模式 · 已生成' : '长辈模式 · 一键配置') : (on ? 'Elder · ready' : 'Elder · setup'), tone: on ? 'good' : 'info' };
}

function panelData(zh) {
  const s = load();
  return {
    genText: s.generatedAt > 0
      ? (zh ? '已生成（' + new Date(s.generatedAt).toLocaleString(zh ? 'zh-CN' : 'en-US') + '）' : 'generated')
      : (zh ? '还没生成' : 'not yet'),
    targetName: s.targetName || (zh ? '长辈' : 'family'),
    hintText: zh
      ? '三个一键：① 复制「系统设置清单」照着调；② 复制「长辈提示词」粘到对话里发一次；③ 复制「子女指南」发给帮忙配置的家人。插件不直接改你的界面配置，改什么由你决定。'
      : 'Three copy actions: settings checklist, elder prompt, family guide. This plugin never edits your ui.json directly.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('elder-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      const push = () => { try { const s = stripInfo(zh); emit({ text: s.text, icon: 'home', tone: s.tone }); } catch { /* ignore */ } };
      push();
      return () => {};
    });

    ctx.dshGo.panel('elder-mode', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '长辈模式' : 'Elder Mode',
          children: [
            { type: 'metric', label: zh ? '状态' : 'Status', value: { $: 'data.genText' } },
            { type: 'keyValue', items: [
              { label: zh ? '对象称呼' : 'Target', value: { $: 'data.targetName' } },
            ] },
            { type: 'actions', items: [
              { label: zh ? '① 复制系统设置清单' : '1. Copy settings list', action: 'copy-settings', icon: 'copy', style: 'primary' },
              { label: zh ? '② 复制长辈提示词' : '2. Copy elder prompt', action: 'copy-prompt', icon: 'write' },
              { label: zh ? '③ 复制子女指南' : '3. Copy family guide', action: 'copy-guide', icon: 'group' },
            ] },
            { type: 'options', id: 'pick-target', options: [
              { label: zh ? '给爸妈用' : 'Parents', value: '爸妈' },
              { label: zh ? '给爷爷奶奶用' : 'Grandparents', value: '爷爷奶奶' },
              { label: zh ? '给自己（低视力）' : 'Myself (low vision)', value: '自己' },
            ], selected: { $: 'data.targetName' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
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
        'pick-target': (scope, event) => {
          const s = load();
          s.targetName = String(event?.value || '').slice(0, 12);
          save();
          return { toast: '已记录', type: 'refresh', id: 'elder-mode' };
        },
        'copy-settings': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const s = load();
          s.generatedAt = Date.now(); save();
          return { copy: SETTINGS_LIST.join('\n'), toast: zh ? '已复制设置清单（共 6 条）' : 'Copied' };
        },
        'copy-prompt': (scope, event) => {
          const s = load();
          const who = s.targetName || '长辈';
          return { copy: ELDER_PROMPT, toast: `已复制提示词，粘贴进对话发给 ${who} 用的 AI` };
        },
        'copy-guide': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          return { copy: FAMILY_GUIDE, toast: zh ? '已复制子女指南' : 'Copied' };
        },
      },
    });
  });
}

export function activate() { load(); }
export function deactivate() { state = { generatedAt: 0, targetName: '' }; }
