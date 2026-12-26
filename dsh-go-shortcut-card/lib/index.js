// 操作速查卡（Shortcut Card）—— DSH Go 常用操作速查
export const name = 'dsh-go-shortcut-card';

const TIPS = [
  { zh: '胶囊：输入框上方的小按钮，点一下触发插件快捷动作', en: 'Capsules: small buttons above the input box' },
  { zh: '状态条：输入框上方的常驻提示/数字（用量、健康、计时）', en: 'Strips: persistent readouts above input' },
  { zh: '长按 AI 回复：弹出菜单，里面按插件分组的动作', en: 'Long-press a reply: plugin actions in the menu' },
  { zh: '面板：对话详情页「插件」页签，或「全部功能」列表', en: 'Panels: 插件 tab in chat details / All features' },
  { zh: '装插件：dsh plugin --profile web add <包名>', en: 'Install: dsh plugin --profile web add <pkg>' },
  { zh: '插件市场：在 DSH Go 里搜插件名直接安装', en: 'Market: search plugin names in DSH Go' },
  { zh: '改界面：设置 → 主题 / 编辑 ui.json（字号、隐藏元素、顶栏按钮）', en: 'UI: Settings → theme, or edit ui.json' },
  { zh: '备份：设置里导出 / 恢复对话备份', en: 'Backup: export / restore chats in Settings' },
];

function stripInfo(zh) {
  return { text: zh ? `操作速查卡 · ${TIPS.length} 条` : `Shortcut card · ${TIPS.length} tips`, tone: 'info' };
}

function panelData(zh) {
  const items = TIPS.map(t => ({ label: zh ? t.zh : t.en, tone: 'info' }));
  const all = TIPS.map((t, i) => `${i + 1}. ${zh ? t.zh : t.en}`).join('\n');
  return {
    countText: String(TIPS.length),
    items,
    allText: all,
    hintText: zh
      ? '一页速查：胶囊 / 状态条 / 长按菜单 / 面板 / 装插件 / 插件市场 / 界面 / 备份。不联网，纯文本。'
      : 'Cheat sheet: capsules, strips, long-press menu, panels, install, market, UI, backup.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('shortcut-card-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'list', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 600_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('shortcut-card', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '操作速查卡' : 'Shortcut Card',
          children: [
            { type: 'metric', label: zh ? '速查条目' : 'Tips', value: { $: 'data.countText' } },
            { type: 'list', title: zh ? '常用操作' : 'Common actions', items: { $: 'data.items' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制速查卡' : 'Copy cheat sheet', action: 'copy-all', icon: 'copy', style: 'primary' },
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
        'copy-all': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const d = panelData(zh);
          return { copy: d.allText, toast: zh ? '速查卡已复制' : 'Cheat sheet copied' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
