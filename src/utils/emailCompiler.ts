import type { EmailBlock, EmailData } from '../types';
import { getRenderSettings, renderBlock, type RenderOptions, type RenderSettings } from './blockRenderer';
import { normalizeBlocks } from './blockNormalizer';
import { escapeHtml, sanitizeCss, sanitizeEmailHtml } from './security';

export interface ExportOptions {
  /**
   * Keeps the editor attributes so the file can be imported back block by block.
   * Turn off for the leanest HTML.
   */
  markers?: boolean;
}

/** Hidden inbox preview text, padded so clients don't pull body text after it. */
function preheaderHtml(preheader: string, color: string): string {
  const text = preheader.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const filler = '&#847;&zwnj;&nbsp;'.repeat(Math.max(0, 100 - text.length));
  return `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;color:${color};mso-hide:all;">${escapeHtml(text)}${filler}</div>`;
}

/** CSS that depends on a <style> tag: resets and the phone layout. Everything else is inline. */
function headCss(settings: RenderSettings, blocks: EmailBlock[]): string {
  // The comments let the importer give this CSS back to the block it belongs to.
  const custom = Array.from(new Set(blocks.map((b) => (b.type === 'html' ? sanitizeCss(b.htmlCss) : '')).filter(Boolean)))
    .map((css) => `/*r9-html*/${css}/*r9-html-end*/`);
  return `body{margin:0;padding:0;width:100%;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;}
img{-ms-interpolation-mode:bicubic;}
@media only screen and (max-width:${settings.contentWidth + 19}px){.r9-card{width:100% !important;}}
@media only screen and (max-width:480px){
.r9-col{display:block !important;width:100% !important;box-sizing:border-box !important;}
.r9-hide-mobile{display:none !important;max-height:0 !important;overflow:hidden !important;}
}${custom.length ? `\n${custom.join('\n')}` : ''}`;
}

/** The document around the blocks, shared by the canvas and the exported e-mail. */
export function emailDocument(blocks: EmailBlock[], data: Partial<EmailData> | undefined, options: Omit<RenderOptions, 'settings'>, extraHead = ''): string {
  const settings = getRenderSettings(data);
  const { bodyBgColor: bodyBg, contentBgColor: contentBg, contentWidth } = settings;
  const isExport = options.mode === 'export';
  const content = blocks.map((block) => renderBlock(block, { ...options, settings })).filter(Boolean).join('\n');
  const subject = (data?.subject || '').trim();
  // Word (classic Outlook) ignores max-width, so it gets a fixed-width table around the card.
  const msoOpen = isExport ? `<!--[if mso]><table role="presentation" width="${contentWidth}" align="center" border="0" cellpadding="0" cellspacing="0"><tr><td><![endif]-->` : '';
  const msoClose = isExport ? '<!--[if mso]></td></tr></table><![endif]-->' : '';
  // A design imported as is already brings its own page and card.
  const isBare = blocks.length === 1 && blocks[0].type === 'html';
  // Outlook.com drops the attributes of <html>, so the language is repeated here.
  const article = `<div role="article" aria-roledescription="email" aria-label="${escapeHtml(subject || 'E-mail')}" lang="pt-BR">`;
  const linkMarker = options.markers ? ` data-r9-link="${settings.linkColor}"` : '';

  return `<!DOCTYPE html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting" content="">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject || 'E-mail')}</title>
${isExport ? '<!--[if mso]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->' : ''}
<style>
${headCss(settings, blocks)}
</style>
${extraHead}</head>
<body style="margin:0;padding:0;background-color:${bodyBg};">
${isExport ? preheaderHtml(data?.preheader || '', bodyBg) : ''}
${article}
${isBare ? content : `<table role="presentation" class="r9-page" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="${bodyBg}" style="width:100%;background-color:${bodyBg};"><tr><td align="center" style="padding:20px 0;">
${msoOpen}
<table role="presentation" class="r9-card"${linkMarker} id="email-preview-card" width="100%" align="center" border="0" cellpadding="0" cellspacing="0" bgcolor="${contentBg}" style="width:100%;max-width:${contentWidth}px;margin:0 auto;background-color:${contentBg};"><tr><td style="padding:0;">
${content}
</td></tr></table>
${msoClose}
</td></tr></table>`}
</div>
</body>
</html>`;
}

/** The e-mail that is sent. */
export function compileBlocksForEmail(blocks: EmailBlock[], data?: Partial<EmailData>, options: ExportOptions = {}): string {
  return sanitizeEmailHtml(emailDocument(normalizeBlocks(blocks), data, { mode: 'export', markers: options.markers ?? true }));
}

export function compileTransportHtml(data: EmailData, blocks: EmailBlock[], options?: ExportOptions): string {
  // The visual editor is authoritative when the document source is blocks.
  if (data.contentSource === 'html' && data.customCodeHtml) return sanitizeEmailHtml(data.customCodeHtml);
  return compileBlocksForEmail(blocks, data, options);
}

/** Smaller HTML: drops the whitespace between tags. Conditional comments are kept. */
export function minifyEmailHtml(html: string): string {
  return html.replace(/>\s*\n\s*</g, '><').replace(/\n{2,}/g, '\n').trim();
}
