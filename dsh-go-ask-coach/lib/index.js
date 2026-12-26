// 提问教练（Ask Coach）—— 提供「把模糊问题写成清晰提问」的模板结构
export const name = 'dsh-go-ask-coach';

const TEMPLATES = [
  {
    id: 'daily',
    nameZh: '日常问题', nameEn: 'Daily',
    bodyZh: '【背景】\n（发生了什么，相关人物/时间）\n【我想做什么】\n（一句话目标）\n【限制条件】\n（预算、时间、不能做的事）\n【希望的回答格式】\n（分点/表格/一段话，多长）',
    bodyEn: '[Context]\n(what happened)\n[Goal]\n(one sentence)\n[Constraints]\n(budget, time, do-nots)\n[Output format]\n(bullets/table/paragraph)',
  },
  {
    id: 'code',
    nameZh: '写代码', nameEn: 'Coding',
    bodyZh: '【场景/技术栈】\n（语言、框架、运行环境）\n【我的目标】\n（要做成什么）\n【已有代码/报错】\n（关键片段或错误信息，脱敏）\n【验收标准】\n（怎样算成功）',
    bodyEn: '[Stack]\n(language, framework, runtime)\n[Goal]\n[Existing code/errors]\n(redacted)\n[Acceptance]\n(how we know it works)',
  },
  {
    id: 'study',
    nameZh: '学知识', nameEn: 'Learning',
    bodyZh: '【我在学】\n（主题/教材）\n【我已经懂的】\n【不懂的点】\n（具体哪一步）\n【想多细说】\n（像给小学生/像给大学生）',
    bodyEn: '[Topic]\n[Known]\n[Confused at]\n[Depth]\n(kid-friendly / college level)',
  },
];

let selected = 'daily';

function cur(zh) {
  const t = TEMPLATES.find(x => x.id === selected) || TEMPLATES[0];
  return zh ? t.bodyZh : t.bodyEn;
}

function stripInfo(zh) {
  return { text: zh ? '提问教练 · 3 个模板' : 'Ask Coach · 3 templates', tone: 'info' };
}

function panelData(zh) {
  return {
    current: zh ? (TEMPLATES.find(t => t.id === selected)?.bodyZh || '') : (TEMPLATES.find(t => t.id === selected)?.bodyEn || ''),
    options: TEMPLATES.map(t => ({ label: zh ? t.nameZh : t.nameEn, value: t.id })),
    selected,
    hintText: zh
      ? '复制模板后粘贴进输入框，把括号里的内容换成你自己的问题。清晰提问 = 背景 + 目标 + 约束 + 期望格式。'
      : 'Copy a template, paste it into the input, and fill in the brackets. Clear prompt = context + goal + constraints + format.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('ask-coach-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'lightbulb', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 600_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('ask-coach', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '提问教练' : 'Ask Coach',
          children: [
            { type: 'text', text: { $: 'data.current' } },
            { type: 'options', id: 'pick-tpl', options: { $: 'data.options' }, selected: { $: 'data.selected' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制模板' : 'Copy template', action: 'copy-tpl', icon: 'copy', style: 'primary' },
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
        'pick-tpl': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          const v = String(event?.value || 'daily');
          if (TEMPLATES.some(t => t.id === v)) selected = v;
          return { toast: zh ? '已切换模板' : 'Template switched', type: 'refresh', id: 'ask-coach' };
        },
        'copy-tpl': (scope, event) => {
          const zh = !String(event?.locale || 'zh').startsWith('en');
          return { copy: cur(zh), toast: zh ? '模板已复制，粘进输入框照着填' : 'Template copied' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
