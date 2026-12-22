import { describe, expect, it } from 'vitest';
import { importEmail, parseHtmlToBlocks } from '../src/utils/htmlParser';

const LONG = 'Um texto com tamanho suficiente para ser uma coluna de verdade no e-mail.';

describe('HTML importer: layouts of other e-mail tools', () => {
  it('reads MJML columns (desktop width lives in a min-width media query)', () => {
    const col = (n: number) => `<div class="mj-column-per-50 mj-outlook-group-fix" style="font-size:0px;text-align:left;display:inline-block;vertical-align:top;width:100%;"><table width="100%"><tbody>
      <tr><td align="center"><table><tbody><tr><td style="width:250px;"><img src="https://x.com/${n}.png" width="250" style="width:100%"></td></tr></tbody></table></td></tr>
      <tr><td align="left"><div style="font-size:18px;color:#111111;font-weight:bold">Produto ${n}</div></td></tr>
      <tr><td align="left"><div style="font-size:13px;color:#555555">Descrição do produto ${n} com detalhes</div></td></tr>
      </tbody></table></div>`;
    const html = `<html><head><style>@media only screen and (min-width:480px){.mj-column-per-50{width:50% !important;max-width:50%}}</style></head><body><table align="center" style="width:100%"><tbody><tr><td style="font-size:0px">${col(1)}${col(2)}</td></tr></tbody></table></body></html>`;
    const [block, ...rest] = parseHtmlToBlocks(html);
    expect(rest).toHaveLength(0);
    expect(block.type).toBe('columns');
    expect(block.columns).toHaveLength(2);
    expect(block.columns?.[0].text).toMatch(/font-size: 18px.*<b>Produto 1<\/b>/);
    expect(block.fontSizePx).toBe(13);
  });

  it('reads a photo next to a text with its proportion', () => {
    const html = `<table><tr><td width="200"><img src="https://x.com/a.png" width="200"></td><td width="400"><p>${LONG}</p></td></tr></table>`;
    expect(parseHtmlToBlocks(html)).toMatchObject([{ type: 'columns', columnRatio: '1-2' }]);
  });

  it('recognizes buttons without a link, ghost buttons and their shape', () => {
    const mjml = `<table><tbody><tr><td align="center" bgcolor="#414141" style="border-radius:3px;background:#414141;"><p style="display:inline-block;background:#414141;color:#ffffff;font-size:13px;padding:10px 25px;border-radius:3px;">Comprar</p></td></tr></tbody></table><p>${LONG}</p>`;
    expect(parseHtmlToBlocks(mjml)[0]).toMatchObject({ type: 'button', buttonLabel: 'Comprar', buttonUrl: '', buttonBgColor: '#414141', buttonRadius: 3, buttonPaddingX: 25, buttonPaddingY: 10 });
    const ghost = `<p>${LONG}</p><a href="https://x.com" style="border:2px solid #e11d48;padding:12px 24px;color:#e11d48">Saiba mais</a>`;
    expect(parseHtmlToBlocks(ghost)[1]).toMatchObject({ type: 'button', buttonBgColor: '#ffffff', buttonTextColor: '#e11d48', buttonBorderWidth: 2, buttonBorderColor: '#e11d48' });
  });

  it('turns a navigation menu into one line instead of a stack of buttons', () => {
    const cell = (label: string) => `<td style="padding:10px"><a href="https://loja.com.br/${label}" style="color:#000000;display:inline-block;padding:10px;text-decoration:none">${label}</a></td>`;
    const blocks = parseHtmlToBlocks(`<table><tr><td bgcolor="#ffe119"><table><tr>${cell('Home')}${cell('Blog')}${cell('Loja')}</tr></table></td></tr></table><p>${LONG}</p>`);
    expect(blocks.map((b) => b.type)).toEqual(['text', 'text']);
    expect(blocks[0].text).toMatch(/Home.*\|.*Blog.*\|.*Loja/);
  });

  it('brings page and card colors, and paints only what differs from the card', () => {
    const { blocks, settings } = importEmail(`<body style="background:#101010"><table width="640" align="center" bgcolor="#222222"><tr><td style="color:#eeeeee"><p>${LONG}</p><p>${LONG}</p></td></tr></table></body>`);
    expect(settings).toMatchObject({ bodyBgColor: '#101010', contentBgColor: '#222222', contentWidthPx: 640 });
    expect(blocks.every((b) => b.bgColor === undefined)).toBe(true);
  });

  it('keeps the original order when the title is not first in a banner', () => {
    const blocks = parseHtmlToBlocks(`<table><tr><td bgcolor="#fc8838"><p style="font-size:14px">Conheça a</p><p style="font-size:28px">Coleção nova</p></td></tr></table><p>${LONG}</p><p>${LONG}</p>`);
    expect(JSON.stringify(blocks).indexOf('Conheça')).toBeLessThan(JSON.stringify(blocks).indexOf('Coleção'));
  });
});
