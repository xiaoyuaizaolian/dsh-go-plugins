// 报错词典（Error Glossary）—— 常见错误码人话解释与处置建议
export const name = 'dsh-go-error-glossary';

const TERMS = [
  { code: '401', zh: '未授权：API Key 失效/没填', hint: '检查 API Key，或重新登录账号' },
  { code: '403', zh: '禁止访问：权限不足或触发风控', hint: '换个网络、稍后再试' },
  { code: '429', zh: '请求过多：被限流', hint: '等 Retry-After 时间，降低频率' },
  { code: '500', zh: '服务器内部错误', hint: '稍后重试' },
  { code: '502', zh: '网关错误：网关到上游失败', hint: '重试，或检查网络' },
  { code: '503', zh: '服务不可用：过载或维护', hint: '稍后再试' },
  { code: '504', zh: '网关超时：上游慢', hint: '重试，缩短输入或换模型' },
  { code: 'timeout', zh: '请求超时', hint: '检查网络、缩短输入、重试' },
  { code: '710022002', zh: '豆包风控（需验证）', hint: '等一会儿；自动换号/清 msToken' },
  { code: '710022004', zh: '豆包风控', hint: '等一会儿再试' },
  { code: 'network', zh: '网络错误：断网/DNS', hint: '切换网络后重试' },
];

function items(zh) {
  return TERMS.slice(0, 8).map(t => ({
    label: zh ? `${t.code} · ${t.zh}` : t.code,
    subtitle: zh ? `怎么办：${t.hint}` : t.hint,
    tone: 'info',
  }));
}

function allText(zh) {
  return TERMS.map(t => `${t.code}：${zh ? t.zh + ' → ' + t.hint : t.hint}`).join('\n');
}

function stripInfo(zh) {
  return { text: zh ? `报错词典 · ${TERMS.length} 条` : `Errors · ${TERMS.length} entries`, tone: 'info' };
}

function panelData(zh) {
  return {
    countText: String(TERMS.length),
    items: items(zh),
    hintText: zh
      ? '把常见错误码翻译成人话：401 未授权、429 限流、5xx 上游故障、timeout 超时、风控码等；每条附「怎么办」。'
      : 'Plain-language meanings and next steps for common error codes.',
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('error-glossary-strip', (scope, emit, caps) => {
      const zh = !String(caps?.locale || 'zh').startsWith('en');
      let alive = true;
      const push = () => { if (!alive) return; try { const s = stripInfo(zh); emit({ text: s.text, icon: 'info', tone: s.tone }); } catch { /* ignore */ } };
      push();
      const t = setInterval(push, 600_000);
      return () => { alive = false; clearInterval(t); };
    });

    ctx.dshGo.panel('error-glossary', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '报错词典' : 'Error Glossary',
          children: [
            { type: 'metric', label: zh ? '收录条目' : 'Entries', value: { $: 'data.countText' } },
            { type: 'list', title: zh ? '常见报错' : 'Common errors', items: { $: 'data.items' } },
            { type: 'text', text: { $: 'data.hintText' }, tone: 'muted' },
            { type: 'actions', items: [
              { label: zh ? '复制全部' : 'Copy all', action: 'copy-all', icon: 'copy', style: 'primary' },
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
          return { copy: allText(zh), toast: zh ? '词典已复制' : 'Glossary copied' };
        },
      },
    });
  });
}

export function activate() {}
export function deactivate() {}
