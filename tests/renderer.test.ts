import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import type { BlockType, EmailBlock, EmailData } from '../src/types';
import { createDefaultBlock } from '../src/utils/brandKit';
import { normalizeBlock } from '../src/utils/blockNormalizer';
import { compileBlocksToHtml } from '../src/utils/compiler';
import { compileBlocksForEmail, minifyEmailHtml } from '../src/utils/emailCompiler';
import { extractEmailSettings, htmlToRawBlock, importEmail, parseHtmlToBlocks } from '../src/utils/htmlParser';

const ALL: EmailBlock[] = [
  { id: 'h', type: 'header_text', headerTitle: 'Matrículas<br/>abertas', headerSubtitle: 'Só até sexta', headerBgColor: '#003bb3', headerTextColor: '#ffffff', headerSubtitleColor: '#ffee00', fontSizePx: 30, headerSubtitleSizePx: 34, alignment: 'left', isBold: true, paddingTop: 50 },
  { id: 'hi', type: 'header_image', imageUrl: 'https://cdn.site.com/logo.png', imageAlt: 'Logo', imageWidthPx: 200, alignment: 'left', bgColor: '#eeeeee' },
  { id: 't', type: 'title', text: 'Título <b>forte</b>', fontSizePx: 28, textColor: '#1e1b4b', alignment: 'center', isBold: true, lineHeight: '1.2' },
  { id: 's', type: 'subtitle', text: 'Subtítulo', fontSizePx: 18, textColor: '#475569', isBold: false, isItalic: true },
  { id: 'x', type: 'text', text: 'Olá {{nome}}, veja <a href="https://site.com.br/a">isto</a>.<ul><li>Um</li><li>Dois</li></ul>', fontSizePx: 15, textColor: '#334155', lineHeight: '1.6', alignment: 'justify', isBold: false, hideOnMobile: true },
  { id: 'b', type: 'button', buttonLabel: 'Quero <b>já</b>', buttonUrl: 'https://site.com.br/i?a=1&b=2', buttonBgColor: '#e11d48', buttonTextColor: '#ffffff', buttonWidth: 'full', alignment: 'right', fontSizePx: 17, isBold: true, buttonRadius: 24, buttonBorderWidth: 2, buttonBorderColor: '#000000', buttonPaddingX: 40, buttonPaddingY: 18 },
  { id: 'i', type: 'image', imageUrl: 'https://cdn.site.com/foto.png', imageAlt: 'Alunos', imageLink: 'https://site.com.br/foto', imageWidthPx: 480, imageRadius: 12, alignment: 'right', imageCaption: 'Campus' },
  { id: 'd', type: 'divider', dividerStyle: 'dashed', dividerColor: '#ff0000', dividerHeight: 3 },
  { id: 'c', type: 'coupon', couponCode: 'PROMO30', couponDiscount: '30% OFF', couponTitle: 'Só hoje', couponExpiry: 'Até 30/12', couponBgColor: '#f0fdf4', couponBorderColor: '#16a34a', fontSizePx: 26, textColor: '#0f172a' },
  { id: 'so', type: 'social', instagramUrl: 'https://instagram.com/r9', youtubeUrl: 'https://youtube.com/@r9', tiktokUrl: 'https://tiktok.com/@r9', facebookUrl: 'https://facebook.com/r9', websiteUrl: 'https://r9.com', socialStyle: 'pill', socialColor: '#111111', alignment: 'left', fontSizePx: 14 },
  { id: 'co', type: 'columns', columnRatio: '1-2', columns: [{ imageUrl: 'https://cdn.site.com/b.png', imageAlt: 'B' }, { text: 'Curso <b>B</b>', buttonLabel: 'Ver', buttonUrl: 'https://site.com.br/b' }], buttonBgColor: '#0055aa', buttonTextColor: '#ffffff', textColor: '#334155', fontSizePx: 14, alignment: 'left', buttonRadius: 0, buttonPaddingX: 18, buttonPaddingY: 10, lineHeight: '1.5' },
  { id: 'sp', type: 'spacer', spacerHeight: 40, bgColor: '#fafafa' },
  { id: 'ht', type: 'html', html: '<table><tbody><tr><td class="x">Livre</td></tr></tbody></table>', htmlCss: '.x{color:red}' },
  { id: 'f', type: 'footer', footerText: 'Enviado para {{email}}', footerBgColor: '#f8fafc', footerTextColor: '#64748b', fontSizePx: 12, alignment: 'center', isBold: false },
];
const data = { subject: 'Assunto', preheader: 'Prévia', bodyBgColor: '#222222', contentBgColor: '#fffbeb', linkColor: '#0f766e', contentWidthPx: 640 } as EmailData;

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

describe('single renderer', () => {
  it('sends the same structure that the canvas shows', () => {
    const shape = (html: string) => Array.from(parse(html).querySelectorAll('.r9-card [data-block-id]')).map((el) => {
      const td = el.querySelector('td');
      return [el.getAttribute('data-r9-type'), td?.getAttribute('style')?.replace(/;$/, ''), el.querySelectorAll('td').length];
    });
    expect(shape(compileBlocksForEmail(ALL, data))).toEqual(shape(compileBlocksToHtml(ALL, data)));
  });

  it('uses table cells for padding (Outlook ignores it on div and p)', () => {
    const doc = parse(compileBlocksForEmail(ALL.filter((b) => b.type !== 'html' && b.type !== 'coupon' && b.type !== 'image'), data));
    const padded = Array.from(doc.querySelectorAll('div[style],p[style]')).filter((el) => /padding:(?!0(?:px)?(?:[;\s]|$))/.test(el.getAttribute('style') || ''));
    expect(padded).toEqual([]);
    expect(doc.querySelectorAll('table:not([role="presentation"])').length).toBe(0);
  });

  it('leaves out empty blocks instead of sending placeholders', () => {
    const empties = (['header_text', 'title', 'subtitle', 'text', 'button', 'image', 'header_image', 'coupon', 'social', 'footer', 'columns', 'html'] as BlockType[])
      .map((type) => ({ id: type, type } as EmailBlock));
    const html = compileBlocksForEmail(empties, data);
    expect(parse(html).querySelectorAll('[data-block-id]')).toHaveLength(0);
    expect(parse(html).body.textContent?.replace(/Prévia|[\s͏‌ ]/g, '')).toBe('');
    // The canvas still shows where to type.
    expect(parse(compileBlocksToHtml(empties)).querySelectorAll('[data-block-id]')).toHaveLength(empties.length);
  });

  it('writes the link color inline and applies the e-mail settings', () => {
    const html = compileBlocksForEmail(ALL, data);
    expect(html).toMatch(/<a href="https:\/\/site\.com\.br\/a"[^>]*style="color:#0f766e;text-decoration:underline;?"/);
    expect(html).toContain('max-width:640px');
    expect(html).toContain('bgcolor="#222222"');
    expect(html).toContain('<!--[if mso]><table role="presentation" width="640"');
    expect(html).toContain('r9-hide-mobile');
  });

  it('can export without editor attributes, and smaller', () => {
    const full = compileBlocksForEmail(ALL, data);
    const lean = minifyEmailHtml(compileBlocksForEmail(ALL, data, { markers: false }));
    expect(lean).not.toMatch(/data-(block|inline|r9)/);
    expect(lean).toContain('<!--[if mso]>');
    expect(lean.length).toBeLessThan(full.length);
  });
});

describe('export → import round trip', () => {
  const clean = (blocks: EmailBlock[]) => blocks.map((block) => JSON.parse(JSON.stringify(block)));

  it('gives back every block with every property', () => {
    const imported = clean(importEmail(compileBlocksForEmail(ALL, data)).blocks);
    clean(ALL).forEach((block, index) => expect(imported[index]).toMatchObject(block));
    expect(imported).toHaveLength(ALL.length);
  });

  it('is stable: a second trip changes nothing', () => {
    const once = parseHtmlToBlocks(compileBlocksForEmail(ALL, data));
    const twice = parseHtmlToBlocks(compileBlocksForEmail(once, data));
    expect(clean(twice)).toEqual(clean(once));
  });

  it('gives back the e-mail settings', () => {
    expect(extractEmailSettings(compileBlocksForEmail(ALL, data))).toEqual({ bodyBgColor: '#222222', contentBgColor: '#fffbeb', linkColor: '#0f766e', contentWidthPx: 640 });
  });

  it.each(['legacy-preview', 'legacy-export'])('still reads HTML saved by the previous version (%s)', (name) => {
    const blocks = parseHtmlToBlocks(readFileSync(`tests/fixtures/${name}.html`, 'utf8'));
    expect(blocks.map((b) => b.type)).toEqual(['header_text', 'header_image', 'title', 'subtitle', 'text', 'button', 'image', 'divider', 'coupon', 'social', 'columns', 'footer']);
    expect(blocks[5]).toMatchObject({ buttonLabel: 'Quero me inscrever', buttonUrl: 'https://site.com.br/i?a=1&b=2', buttonBgColor: '#e11d48', buttonWidth: 'full' });
    expect(blocks[10].columns).toHaveLength(2);
  });
});

describe('block defaults', () => {
  it('every block type has valid default content', () => {
    for (const type of ['header_text', 'header_image', 'title', 'subtitle', 'text', 'button', 'image', 'coupon', 'divider', 'social', 'footer', 'columns', 'spacer', 'html'] as BlockType[]) {
      const block = createDefaultBlock(type, 'x');
      expect(normalizeBlock(block)).toMatchObject(JSON.parse(JSON.stringify(block)));
    }
  });
});

describe('importing a design as is', () => {
  const html = `<html><head><style>.a{color:#ff0000}@media (max-width:480px){.a{font-size:20px!important}}@import url(x.css);</style></head>
    <body><div style="display:none">Prévia</div><table width="600"><tr><td class="a" onclick="x()">Olá<!--[if mso]><p>o</p><![endif]--></td></tr></table><script>alert(1)</script></body></html>`;

  it('keeps markup and media queries, and drops scripts and the preheader', () => {
    const block = htmlToRawBlock(html)!;
    expect(block.html).toContain('class="a"');
    expect(block.html).not.toMatch(/script|onclick|Prévia/);
    expect(block.htmlCss).toContain('@media (max-width:480px)');
    expect(block.htmlCss).not.toContain('@import');
    const out = compileBlocksForEmail([block], data);
    expect(out).toContain('.a{font-size:20px!important}');
    expect(out).not.toContain('r9-card"');
  });
});
