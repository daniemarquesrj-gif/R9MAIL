import type { EmailBlock, EmailData } from '../types';
import { normalizeBlock } from './blockNormalizer';
import { contrastRatio } from './color';
import {
  escapeHtml, normalizeLinkInput, sanitizeCssValue, sanitizeEmailFragment, sanitizeRichText, sanitizeUrl,
} from './security';

/*
 * Single renderer for the canvas, the previews and the exported e-mail, so what is
 * seen in the editor is what gets sent.
 *
 * Every block is one full-width <table> whose <td> carries background, padding and
 * typography. Classic Outlook for Windows renders with Word, which ignores padding on
 * <div>/<a> and every declaration marked !important, so neither is relied upon.
 */

export interface RenderSettings {
  bodyBgColor: string;
  contentBgColor: string;
  linkColor: string;
  contentWidth: number;
}

export interface RenderOptions {
  /** `canvas`: placeholders for empty content. `export`: empty content is left out. */
  mode: 'canvas' | 'export';
  settings: RenderSettings;
  /** Editor attributes (block id, inline-edit field) that allow a faithful re-import. */
  markers: boolean;
}

export const DEFAULT_FONT = 'Helvetica, Arial, sans-serif';
export const MIN_CONTENT_WIDTH = 480;
export const MAX_CONTENT_WIDTH = 760;

export function getRenderSettings(data?: Partial<EmailData> | null): RenderSettings {
  const color = (value: unknown, fallback: string) =>
    (typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value.trim()) ? value.trim() : fallback);
  const width = Number(data?.contentWidthPx);
  return {
    bodyBgColor: color(data?.bodyBgColor, '#f1f5f9'),
    contentBgColor: color(data?.contentBgColor, '#ffffff'),
    linkColor: color(data?.linkColor, '#2563eb'),
    contentWidth: Number.isFinite(width) && width > 0 ? Math.round(Math.max(MIN_CONTENT_WIDTH, Math.min(MAX_CONTENT_WIDTH, width))) : 600,
  };
}

/** Default spacing of each block type: top, bottom, sides. */
export const DEFAULT_PADDING: Record<EmailBlock['type'], [number, number, number]> = {
  header: [36, 36, 24],
  header_text: [36, 36, 24],
  header_image: [0, 0, 0],
  title: [24, 8, 28],
  subtitle: [4, 12, 28],
  text: [12, 12, 28],
  button: [20, 20, 28],
  image: [0, 0, 0],
  coupon: [20, 20, 28],
  divider: [16, 16, 28],
  social: [16, 16, 28],
  footer: [20, 20, 24],
  columns: [16, 16, 20],
  spacer: [0, 0, 0],
  html: [0, 0, 0],
};

export const DEFAULT_FONT_SIZE: Record<EmailBlock['type'], number> = {
  header: 28, header_text: 28, header_image: 12, title: 28, subtitle: 18, text: 15, button: 15,
  image: 12, coupon: 22, divider: 16, social: 13, footer: 12, columns: 14, spacer: 16, html: 16,
};

export const SOCIAL_NETWORKS = [
  { key: 'instagramUrl', label: 'Instagram' },
  { key: 'whatsappUrl', label: 'WhatsApp' },
  { key: 'facebookUrl', label: 'Facebook' },
  { key: 'linkedinUrl', label: 'LinkedIn' },
  { key: 'youtubeUrl', label: 'YouTube' },
  { key: 'tiktokUrl', label: 'TikTok' },
  { key: 'twitterUrl', label: 'X' },
  { key: 'websiteUrl', label: 'Site' },
] as const;

export function getBlockPadding(block: EmailBlock): { top: number; bottom: number; x: number } {
  const [top, bottom, x] = DEFAULT_PADDING[block.type];
  return { top: block.paddingTop ?? top, bottom: block.paddingBottom ?? bottom, x: block.paddingX ?? x };
}

export const safeHref = (value: unknown): string => sanitizeUrl(normalizeLinkInput(value), 'href');
const css = (value: unknown, fallback = ''): string => sanitizeCssValue(value, fallback);
const attrUrl = (url: string): string => url.replace(/&(?!(?:[a-z]+|#\d+);)/gi, '&amp;');

type Align = 'left' | 'center' | 'right';
const boxAlign = (value: EmailBlock['alignment'], fallback: Align): Align =>
  (value === 'left' || value === 'center' || value === 'right' ? value : fallback);

/** True when a rich-text value has something to show. */
export function hasContent(html: unknown): boolean {
  return String(html ?? '').replace(/<[^>]*>/g, '').replace(/&nbsp;|&zwnj;|\s/g, '') !== '';
}

/**
 * Rich text for sending. E-mail clients have their own margins for <p>/<ul> and their
 * own link color, so both are written inline; the canvas gets the same look from CSS
 * to avoid leaking these styles into the text while it is being edited.
 */
function richText(value: unknown, options: RenderOptions, linkColor = options.settings.linkColor): string {
  const html = sanitizeRichText(String(value ?? '').replace(/\n/g, '<br/>'));
  if (options.mode === 'canvas' || !/<(?:a|p|ul|ol|li|h[1-6]|blockquote)\b/i.test(html) || typeof DOMParser === 'undefined') return html;
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return html;
  const prepend = (selector: string, style: string) => root.querySelectorAll(selector).forEach((el) => {
    const own = el.getAttribute('style') || '';
    if (!/margin/i.test(own)) el.setAttribute('style', `${style}${own}`);
  });
  root.querySelectorAll('a').forEach((a) => {
    const style = a.getAttribute('style') || '';
    const color = /(?:^|;)\s*color\s*:/i.test(style) ? '' : `color:${linkColor};`;
    const decoration = /text-decoration/i.test(style) ? '' : 'text-decoration:underline;';
    a.setAttribute('style', `${color}${decoration}${style}`);
    a.setAttribute('target', '_blank');
  });
  prepend('p', 'margin:0 0 1em 0;');
  prepend('ul,ol', 'margin:0 0 1em 0;padding:0 0 0 24px;');
  prepend('blockquote', 'margin:0 0 1em 0;padding:0 0 0 16px;');
  root.querySelectorAll('p:last-child,ul:last-child,ol:last-child').forEach((el) => {
    if (el.parentElement === root) el.setAttribute('style', (el.getAttribute('style') || '').replace('0 0 1em 0', '0'));
  });
  return root.innerHTML;
}

function typography(block: EmailBlock, defaults: { size: number; color: string; align: string; bold?: boolean; lineHeight?: string }): string {
  const legacySizes: Record<string, number> = { sm: 18, md: 22, lg: 26, xl: 30 };
  const size = block.fontSizePx || (block.fontSize ? legacySizes[block.fontSize] : 0) || defaults.size;
  const decoration = [block.isUnderline && 'underline', block.isStrikethrough && 'line-through'].filter(Boolean).join(' ');
  return [
    `font-family:${css(block.fontFamily, DEFAULT_FONT) || DEFAULT_FONT}`,
    `font-size:${size}px`,
    `line-height:${css(block.lineHeight, '1.5') || defaults.lineHeight || '1.5'}`,
    `font-weight:${block.isBold ?? defaults.bold ? 'bold' : 'normal'}`,
    block.isItalic && 'font-style:italic',
    decoration && `text-decoration:${decoration}`,
    block.textTransform && block.textTransform !== 'none' && `text-transform:${block.textTransform}`,
    `color:${css(block.textColor || defaults.color, defaults.color)}`,
    `text-align:${defaults.align}`,
  ].filter(Boolean).join(';') + ';';
}

interface ButtonLook {
  label: string;
  url: string;
  bg: string;
  color: string;
  align: Align;
  full: boolean;
  radius: number;
  borderWidth: number;
  borderColor: string;
  padY: number;
  padX: number;
  text: string;
  field: string;
}

/**
 * Bulletproof button: the color, shape and (for Outlook, `mso-padding-alt`) the padding
 * belong to the table cell, so it still looks like a button if the client restyles or
 * strips the link. There is one single <a>, with no conditional comments, so trackers
 * and copy/paste into other tools can't separate the link from the button.
 */
function renderButton(b: ButtonLook, options: RenderOptions): string {
  const border = b.borderWidth ? `border:${b.borderWidth}px solid ${b.borderColor};` : '';
  const field = options.mode === 'canvas' || options.markers ? ` data-inline-edit="${b.field}"` : '';
  const placeholder = options.mode === 'canvas' ? ' data-placeholder="Texto do botão"' : '';
  const width = b.full ? ' width="100%"' : '';
  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0" align="${b.align}"${width} class="r9-btn" style="border-collapse:separate;${b.full ? 'width:100%;' : ''}"><tr><td align="center" valign="middle" bgcolor="${b.bg}" style="background-color:${b.bg};border-radius:${b.radius}px;${border}mso-padding-alt:${b.padY}px ${b.padX}px;">`
    + `<a href="${attrUrl(b.url || '#')}" target="_blank"${field}${placeholder} class="btn ${b.full ? 'btn-full' : 'btn-auto'}" style="display:${b.full ? 'block' : 'inline-block'};background-color:${b.bg};color:${b.color};${b.text}line-height:1.25;text-align:center;text-decoration:none;padding:${b.padY}px ${b.padX}px;border-radius:${b.radius}px;mso-padding-alt:0px;">${b.label}</a>`
    + '</td></tr></table>';
}

function buttonText(block: EmailBlock, size: number): string {
  return [
    `font-family:${css(block.fontFamily, DEFAULT_FONT) || DEFAULT_FONT}`,
    `font-size:${size}px`,
    `font-weight:${block.isBold === false ? 'normal' : 'bold'}`,
    block.isItalic && 'font-style:italic',
    block.textTransform && block.textTransform !== 'none' && `text-transform:${block.textTransform}`,
  ].filter(Boolean).join(';') + ';';
}

function renderImage(o: {
  src: string; alt: string; link: string; width: number; align: Align; radius: number; className: string;
  /** Room kept below the image. */
  gap?: number;
}): string {
  const gap = o.gap ?? 0;
  const margin = o.align === 'left' ? `0 auto ${gap}px 0` : o.align === 'right' ? `0 0 ${gap}px auto` : `0 auto ${gap}px auto`;
  const img = `<img src="${attrUrl(o.src)}" alt="${o.alt}" width="${o.width}"${o.className ? ` class="${o.className}"` : ''} style="display:block;width:${o.width}px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;margin:${margin};${o.radius ? `border-radius:${o.radius}px;` : ''}" />`;
  return o.link ? `<a href="${attrUrl(o.link)}" target="_blank" style="display:block;text-decoration:none;">${img}</a>` : img;
}

function imagePlaceholder(width: number, text = 'Adicione uma imagem no painel ao lado'): string {
  return `<div style="margin:0 auto;max-width:${width}px;padding:36px 16px;background:#f1f5f9;border:1px dashed #94a3b8;color:#64748b;text-align:center;font:13px ${DEFAULT_FONT};box-sizing:border-box;">${text}</div>`;
}

const COLUMN_WIDTHS: Record<string, number[]> = { '1-2': [34, 66], '2-1': [66, 34] };

/** Returns '' for a block with nothing to show in the exported e-mail. */
export function renderBlock(rawBlock: EmailBlock, options: RenderOptions): string {
  const block = normalizeBlock(rawBlock);
  if (!block) return '';
  const { settings } = options;
  const canvas = options.mode === 'canvas';
  const marked = canvas || options.markers;
  const pad = getBlockPadding(block);
  const innerWidth = Math.max(80, settings.contentWidth - pad.x * 2);

  const edit = (field: string, placeholder: string) =>
    (marked ? ` data-inline-edit="${field}"` : '') + (canvas ? ` data-placeholder="${escapeHtml(placeholder)}"` : '');
  const id = marked && rawBlock.id ? ` data-block-id="${escapeHtml(block.id)}" data-r9-type="${block.type}"` : '';

  const wrap = (content: string, o: { align?: string; bg?: string; style?: string; className?: string } = {}) => {
    const bg = css(o.bg ?? block.bgColor ?? '');
    const className = ['r9-block', o.className, block.hideOnMobile && 'r9-hide-mobile'].filter(Boolean).join(' ');
    return `<table role="presentation"${id} class="${className}" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;"><tr>`
      + `<td${o.align ? ` align="${o.align}"` : ''}${bg ? ` bgcolor="${bg}"` : ''} style="padding:${pad.top}px ${pad.x}px ${pad.bottom}px ${pad.x}px;${bg ? `background-color:${bg};` : ''}${o.style || ''}">${content}</td></tr></table>`;
  };

  switch (block.type) {
    case 'header':
    case 'header_text': {
      if (!canvas && !hasContent(block.headerTitle) && !hasContent(block.headerSubtitle)) return '';
      const bg = css(block.headerBgColor || block.bgColor || '#003bb3', '#003bb3');
      const align = block.alignment || 'center';
      const color = css(block.headerTextColor || '#ffffff', '#ffffff');
      const titleStyle = typography({ ...block, textColor: color, lineHeight: block.lineHeight || '1.25' }, { size: 28, color, align });
      const subtitleColor = css(block.headerSubtitleColor || color, color);
      const showTitle = canvas || hasContent(block.headerTitle);
      const title = showTitle ? `<h1${edit('headerTitle', 'Título do cabeçalho')} style="margin:0;${titleStyle}">${richText(block.headerTitle, options, color)}</h1>` : '';
      const subtitle = hasContent(block.headerSubtitle)
        ? `<p${edit('headerSubtitle', 'Subtítulo')} style="margin:${showTitle ? 14 : 0}px 0 0 0;font-family:${css(block.fontFamily, DEFAULT_FONT) || DEFAULT_FONT};font-size:${block.headerSubtitleSizePx ?? 16}px;line-height:1.4;color:${subtitleColor};text-align:${align};">${richText(block.headerSubtitle, options, subtitleColor)}</p>`
        : '';
      return wrap(title + subtitle, { bg, align });
    }

    case 'title':
    case 'subtitle':
    case 'text': {
      if (!canvas && !hasContent(block.text)) return '';
      const align = block.alignment || 'left';
      const look = {
        title: { tag: 'h2', size: 28, color: '#1e1b4b', bold: true, lineHeight: '1.3', placeholder: 'Escreva o título' },
        subtitle: { tag: 'h3', size: 18, color: '#475569', bold: false, lineHeight: '1.4', placeholder: 'Escreva o subtítulo' },
        text: { tag: 'div', size: 15, color: '#334155', bold: false, lineHeight: '1.6', placeholder: 'Escreva o texto' },
      }[block.type];
      const style = typography(block, { ...look, align });
      return wrap(`<${look.tag}${edit('text', look.placeholder)} style="margin:0;${style}">${richText(block.text, options)}</${look.tag}>`, { align });
    }

    case 'button': {
      if (!canvas && !hasContent(block.buttonLabel)) return '';
      const align = boxAlign(block.alignment, 'center');
      const bg = css(block.buttonBgColor || '#4f46e5', '#4f46e5');
      return wrap(renderButton({
        label: sanitizeRichText(block.buttonLabel),
        url: safeHref(block.buttonUrl),
        bg,
        color: css(block.buttonTextColor || '#ffffff', '#ffffff'),
        align,
        full: block.buttonWidth === 'full',
        radius: block.buttonRadius ?? 8,
        borderWidth: block.buttonBorderWidth ?? 0,
        borderColor: css(block.buttonBorderColor || bg, bg),
        padY: block.buttonPaddingY ?? 14,
        padX: block.buttonPaddingX ?? 28,
        text: buttonText(block, block.fontSizePx ?? 15),
        field: 'buttonLabel',
      }, options), { align });
    }

    case 'image':
    case 'header_image': {
      const src = sanitizeUrl(block.imageUrl, 'src');
      if (!src && !canvas) return '';
      const align = boxAlign(block.alignment, 'center');
      // Outlook obeys the width attribute literally: an image wider than the card would stretch the e-mail.
      const width = Math.min(innerWidth, block.imageWidthPx ?? innerWidth);
      const isHeader = block.type === 'header_image';
      const image = src
        ? renderImage({
          src, width, align, radius: block.imageRadius ?? 0, alt: escapeHtml(block.imageAlt || ''), link: safeHref(block.imageLink),
          className: isHeader ? 'email-header-img' : 'email-banner-img',
        })
        : imagePlaceholder(width);
      const caption = hasContent(block.imageCaption)
        ? `<p${edit('imageCaption', 'Legenda')} style="margin:0;padding:8px 16px;font-family:${DEFAULT_FONT};font-size:12px;line-height:1.4;font-style:italic;color:#64748b;text-align:${align};">${richText(block.imageCaption, options)}</p>`
        : '';
      return wrap(image + caption, { align, className: isHeader ? 'header-img-container' : 'img-container' });
    }

    case 'coupon': {
      if (!canvas && !hasContent(block.couponCode) && !hasContent(block.couponDiscount)) return '';
      const bg = css(block.couponBgColor || '#f0fdf4', '#f0fdf4');
      const border = css(block.couponBorderColor || '#16a34a', '#16a34a');
      const font = css(block.fontFamily, DEFAULT_FONT) || DEFAULT_FONT;
      const color = css(block.textColor || ((contrastRatio('#0f172a', bg) ?? 21) >= 4.5 ? '#0f172a' : '#ffffff'));
      const line = (field: string, placeholder: string, value: unknown, style: string, always = false) =>
        (hasContent(value) || (canvas && always)
          ? `<div${edit(field, placeholder)} style="${style}">${richText(value, options, border)}</div>` : '');
      return wrap(`<table role="presentation" class="r9-coupon" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:separate;"><tr><td align="center" bgcolor="${bg}" style="background-color:${bg};border:2px dashed ${border};border-radius:10px;padding:20px;text-align:center;">`
        + line('couponTitle', 'Título', block.couponTitle, `font-family:${font};font-size:15px;line-height:1.4;color:${color};padding:0 0 6px 0;`)
        + line('couponDiscount', 'Descrição do desconto', block.couponDiscount, `font-family:${font};font-size:13px;line-height:1.4;font-weight:bold;text-transform:uppercase;letter-spacing:1px;color:${border};`, true)
        + line('couponCode', 'CÓDIGO', block.couponCode, `font-family:'Courier New',Courier,monospace;font-size:${block.fontSizePx ?? 22}px;line-height:1.4;font-weight:bold;letter-spacing:2px;color:${color};padding:6px 0 0 0;`, true)
        + line('couponExpiry', 'Validade', block.couponExpiry, `font-family:${font};font-size:12px;line-height:1.4;color:${color};padding:6px 0 0 0;`)
        + '</td></tr></table>');
    }

    case 'divider': {
      const color = css(block.dividerColor || '#e2e8f0', '#e2e8f0');
      return wrap(`<table role="presentation" class="r9-divider" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;"><tr><td style="border-top:${block.dividerHeight ?? 1}px ${block.dividerStyle || 'solid'} ${color};font-size:1px;line-height:1px;">&nbsp;</td></tr></table>`);
    }

    case 'spacer': {
      const height = block.spacerHeight ?? 24;
      const bg = css(block.bgColor || '');
      return `<table role="presentation"${id} class="r9-block r9-spacer${block.hideOnMobile ? ' r9-hide-mobile' : ''}" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;"><tr><td height="${height}"${bg ? ` bgcolor="${bg}"` : ''} style="height:${height}px;font-size:1px;line-height:${height}px;mso-line-height-rule:exactly;${bg ? `background-color:${bg};` : ''}">&nbsp;</td></tr></table>`;
    }

    case 'social': {
      const links = SOCIAL_NETWORKS.map(({ key, label }) => ({ label, url: safeHref(block[key]) })).filter((link) => link.url);
      if (!links.length && !canvas) return '';
      const color = css(block.socialColor || '#4f46e5', '#4f46e5');
      const align = boxAlign(block.alignment, 'center');
      const font = `font-family:${css(block.fontFamily, DEFAULT_FONT) || DEFAULT_FONT};font-size:${block.fontSizePx ?? 13}px;line-height:1.4;font-weight:bold;text-decoration:none;`;
      const pill = block.socialStyle === 'pill';
      const pillText = (contrastRatio('#ffffff', color) ?? 21) >= 3 ? '#ffffff' : '#0f172a';
      const cells = links.map(({ label, url }) => (pill
        ? `<td style="padding:4px;"><table role="presentation" border="0" cellpadding="0" cellspacing="0" style="border-collapse:separate;"><tr><td bgcolor="${color}" style="background-color:${color};border-radius:16px;mso-padding-alt:6px 14px;"><a href="${attrUrl(url)}" target="_blank" style="display:inline-block;padding:6px 14px;color:${pillText};${font}">${label}</a></td></tr></table></td>`
        : `<td style="padding:4px 8px;"><a href="${attrUrl(url)}" target="_blank" style="color:${color};${font}">${label}</a></td>`));
      // Rows of four: five or more networks side by side do not fit a 320px screen.
      const rows: string[] = [];
      for (let i = 0; i < cells.length; i += 4) {
        rows.push(`<table role="presentation" align="${align}" border="0" cellpadding="0" cellspacing="0" style="${align === 'center' ? 'margin:0 auto;' : ''}"><tr>${cells.slice(i, i + 4).join('')}</tr></table>`);
      }
      const content = rows.length > 1
        ? `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">${rows.map((row) => `<tr><td align="${align}">${row}</td></tr>`).join('')}</table>`
        : rows[0] || '<div style="font:13px Helvetica,Arial,sans-serif;color:#94a3b8;text-align:center;">Informe os links das redes sociais no painel ao lado</div>';
      return wrap(content, { align, className: 'social-block' });
    }

    case 'footer': {
      if (!canvas && !hasContent(block.footerText)) return '';
      const align = block.alignment || 'center';
      const color = css(block.footerTextColor || '#64748b', '#64748b');
      const style = typography({ ...block, textColor: color }, { size: 12, color, align });
      return wrap(`<div${edit('footerText', 'Quem envia e como deixar de receber')} style="${style}">${richText(block.footerText, options, color)}</div>`, {
        bg: block.footerBgColor || block.bgColor || '#f8fafc', align,
      });
    }

    case 'columns': {
      const cells = block.columns || [];
      const filled = (cell: typeof cells[number]) => Boolean(sanitizeUrl(cell.imageUrl, 'src')) || hasContent(cell.text) || hasContent(cell.buttonLabel);
      if (!canvas && !cells.some(filled)) return '';
      const count = Math.max(1, cells.length);
      const widths = count === 2 && block.columnRatio ? COLUMN_WIDTHS[block.columnRatio] : undefined;
      const align = boxAlign(block.alignment, 'center');
      const size = block.fontSizePx ?? 14;
      const textStyle = typography({ ...block, isBold: false, isItalic: false, isUnderline: false, isStrikethrough: false }, { size: 14, color: '#334155', align });
      const btnBg = css(block.buttonBgColor || '#4f46e5', '#4f46e5');
      const html = cells.map((cell, index) => {
        const percent = widths?.[index] ?? Math.floor(100 / count);
        const imageWidth = Math.max(40, Math.floor((innerWidth * percent) / 100) - 16);
        const src = sanitizeUrl(cell.imageUrl, 'src');
        const image = src ? renderImage({
          src, alt: escapeHtml(cell.imageAlt || ''), link: safeHref(cell.imageLink), width: Math.min(imageWidth, cell.imageWidthPx ?? imageWidth), align,
          radius: block.imageRadius ?? 0, className: 'r9-col-img', gap: hasContent(cell.text) || hasContent(cell.buttonLabel) ? 12 : 0,
        }) : '';
        const text = hasContent(cell.text)
          ? `<div${edit(`columns.${index}.text`, 'Texto')} style="${textStyle}">${richText(cell.text, options)}</div>` : '';
        const button = hasContent(cell.buttonLabel)
          ? `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tr><td align="${align}" style="padding:12px 0 0 0;">${renderButton({
            label: sanitizeRichText(cell.buttonLabel), url: safeHref(cell.buttonUrl), bg: btnBg,
            color: css(block.buttonTextColor || '#ffffff', '#ffffff'), align, full: false,
            radius: block.buttonRadius ?? 6, borderWidth: block.buttonBorderWidth ?? 0, borderColor: css(block.buttonBorderColor || btnBg, btnBg),
            padY: Math.min(block.buttonPaddingY ?? 10, 20), padX: Math.min(block.buttonPaddingX ?? 18, 28),
            text: buttonText({ ...block, isBold: true, isItalic: false, textTransform: undefined }, Math.max(12, size)), field: `columns.${index}.buttonLabel`,
          }, options)}</td></tr></table>` : '';
        const empty = canvas && !filled(cell) ? '<div style="padding:24px 8px;border:1px dashed #cbd5e1;color:#94a3b8;font:12px Helvetica,Arial,sans-serif;text-align:center;">Coluna vazia</div>' : '';
        return `<td class="r9-col" width="${percent}%" align="${align}" valign="top" style="width:${percent}%;padding:8px;vertical-align:top;text-align:${align};">${image}${text}${button}${empty}</td>`;
      }).join('');
      return wrap(`<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;"><tr>${html}</tr></table>`, { className: 'r9-columns' });
    }

    case 'html': {
      const html = sanitizeEmailFragment(block.html);
      if (!html && !canvas) return '';
      return wrap(html || imagePlaceholder(innerWidth, 'Bloco de HTML vazio: cole o código no painel ao lado'), { className: 'r9-html' });
    }

    default:
      return '';
  }
}
