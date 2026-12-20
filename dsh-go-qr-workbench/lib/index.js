// 二维码工作台 —— 生成二维码 / 选择图片识别二维码
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';

export const name = 'dsh-go-qr-workbench';
const EMPTY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
let lastQr = '';
let lastText = '';

function zhOf(event) { return !String(event?.locale || 'zh').startsWith('en'); }
function dataOf(zh) {
  return {
    qr: lastQr || EMPTY_PNG,
    text: lastText
      ? (zh ? `内容：${lastText.replace(/\s+/g, ' ').slice(0, 220)}` : `Content: ${lastText.replace(/\s+/g, ' ').slice(0, 220)}`)
      : (zh
        ? '复制文字后点「加号 → 生成二维码」；或点「识别二维码」选择一张 PNG/JPG 图片。'
        : 'Copy text then tap "Make QR" in the plus menu, or tap "Scan QR" and pick a PNG/JPG image.'),
  };
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.on('qr-gen', async (scope, event) => {
      const zh = zhOf(event);
      let content = String(scope?.clipboard || '').trim();
      if (!content) content = String(scope?.draft || '').trim();
      if (!content) return { toast: zh ? '剪贴板/输入框里没有内容' : 'No text in clipboard or draft' };
      if (content.length > 1000) content = content.slice(0, 1000);
      try {
        const url = await QRCode.toDataURL(content, { width: 280, margin: 1, errorCorrectionLevel: 'M' });
        lastQr = url; lastText = content;
        return { open: 'panel:qr', toast: zh ? '二维码已生成' : 'QR code generated' };
      } catch {
        return { toast: zh ? '二维码生成失败' : 'Failed to generate QR code' };
      }
    });

    ctx.dshGo.on('qr-scan', async (scope, event) => {
      const zh = zhOf(event);
      const value = event?.value;
      if (!value) return { type: 'pickFile', action: 'qr-scan', maxFiles: 1 };
      if (value.status === 'cancelled' || value.status === 'canceled') return { toast: zh ? '已取消选择' : 'Selection cancelled' };
      if (value.status !== 'selected') return { toast: zh ? '没有选到图片' : 'No image selected' };
      const file = Array.isArray(value.files) ? value.files[0] : null;
      if (!file) return { toast: zh ? '没有选到图片' : 'No image selected' };
      try {
        const bytes = await ctx.dshGo.readPickedFile(file.handle);
        const buf = Buffer.from(bytes);
        let width = 0, height = 0, pixels = null;
        if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50) {
          const png = PNG.sync.read(buf); width = png.width; height = png.height; pixels = png.data;
        } else if (buf.length > 2 && buf[0] === 0xFF && buf[1] === 0xD8) {
          const img = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true }); width = img.width; height = img.height; pixels = img.data;
        } else {
          return { toast: zh ? '仅支持 PNG / JPG 图片' : 'Only PNG / JPG images are supported' };
        }
        if (!width || !height || !pixels) return { toast: zh ? '图片读取失败' : 'Could not read image' };
        const result = jsQR(new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.length), width, height);
        if (!result?.data) return { toast: zh ? '没有识别到二维码' : 'No QR code found' };
        return { copy: String(result.data).slice(0, 8000), toast: zh ? '已识别二维码并复制' : 'QR decoded and copied' };
      } catch {
        return { toast: zh ? '二维码识别失败' : 'QR decode failed' };
      }
    });

    ctx.dshGo.panel('qr', {
      view: (scope, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        return {
          type: 'stack',
          title: zh ? '二维码工作台' : 'QR Workbench',
          children: [
            { type: 'image', src: { $: 'data.qr' }, alt: zh ? '二维码' : 'QR code' },
            { type: 'text', text: { $: 'data.text' }, tone: 'muted' },
            {
              type: 'actions',
              items: [
                { label: zh ? '重新生成' : 'Regenerate', action: 'regen', icon: 'refresh' },
                { label: zh ? '复制内容' : 'Copy text', action: 'copy', icon: 'copy' },
              ],
            },
          ],
        };
      },
      data: (scope, emit, caps) => {
        const zh = !String(caps?.locale || 'zh').startsWith('en');
        emit(dataOf(zh));
        return () => {};
      },
      actions: {
        regen: async (scope, event) => {
          const zh = zhOf(event);
          if (!lastText) return { toast: zh ? '还没有内容，先在加号里生成一次' : 'Nothing to regenerate yet' };
          try {
            const url = await QRCode.toDataURL(lastText, { width: 280, margin: 1, errorCorrectionLevel: 'M' });
            lastQr = url;
            return { patch: { qr: url }, toast: zh ? '已重新生成' : 'Regenerated' };
          } catch { return { toast: zh ? '生成失败' : 'Generation failed' }; }
        },
        copy: (scope, event) => {
          const zh = zhOf(event);
          if (!lastText) return { toast: zh ? '还没有内容' : 'Nothing to copy' };
          return { copy: lastText.slice(0, 8000), toast: zh ? '已复制内容' : 'Copied' };
        },
      },
    });
  });
}
