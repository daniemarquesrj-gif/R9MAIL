import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import type { EmailBlock } from '../src/types';
import { sanitizeBlockPropertyUpdate } from '../src/data/blockProperties';
import { generateSingleBlockHtml } from '../src/utils/compiler';
import { compileBlocksForEmail } from '../src/utils/emailCompiler';
import { parseHtmlToBlocks } from '../src/utils/htmlParser';

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const LINK_IN_LABEL = '<a href="https://site.com.br/inscricao" target="_blank" style="color: #4f46e5; text-decoration: underline;">Inscreva-se</a>';

/** What a recipient needs to see a button: one link, inside a painted cell, with its own padding. */
function expectRealButton(html: string, label: string, href: string) {
  const anchors = Array.from(parse(html).querySelectorAll('a'));
  expect(anchors).toHaveLength(1);
  const [anchor] = anchors;
  expect(anchor.textContent).toBe(label);
  expect(anchor.getAttribute('href')).toBe(href);
  expect(anchor.getAttribute('style')).toMatch(/background-color:#e11d48/);
  expect(anchor.getAttribute('style')).toMatch(/text-decoration:none/);
  expect(anchor.getAttribute('style')).toMatch(/padding:14px 28px/);
  expect(anchor.parentElement?.tagName).toBe('TD');
  expect(anchor.parentElement?.getAttribute('bgcolor')).toBe('#e11d48');
}

describe('buttons stay buttons (they were being sent as plain links)', () => {
  const broken: EmailBlock = { id: 'b', type: 'button', buttonLabel: LINK_IN_LABEL, buttonUrl: '', buttonBgColor: '#e11d48' };

  it('repairs e-mails saved with a link inside the button text', () => {
    expectRealButton(compileBlocksForEmail([broken]), 'Inscreva-se', 'https://site.com.br/inscricao');
    expectRealButton(generateSingleBlockHtml(broken), 'Inscreva-se', 'https://site.com.br/inscricao');
  });

  it('repairs a broken button in HTML exported by the previous version', () => {
    const blocks = parseHtmlToBlocks(readFileSync('tests/fixtures/legacy-broken-button.html', 'utf8'));
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ type: 'button', buttonLabel: 'Inscreva-se', buttonUrl: 'https://site.com.br/inscricao' });
  });

  it('turns a link inserted in the label into the destination of the button', () => {
    expect(sanitizeBlockPropertyUpdate({ buttonLabel: `Vem ${LINK_IN_LABEL}` })).toEqual({ buttonLabel: 'Vem Inscreva-se', buttonUrl: 'https://site.com.br/inscricao' });
  });

  it('does the same for the buttons inside columns', () => {
    const html = compileBlocksForEmail([{ id: 'c', type: 'columns', columns: [{ buttonLabel: LINK_IN_LABEL }, { text: 'B' }] }]);
    const anchors = parse(html).querySelectorAll('a');
    expect(anchors).toHaveLength(1);
    expect(anchors[0].getAttribute('href')).toBe('https://site.com.br/inscricao');
    expect(anchors[0].getAttribute('style')).toContain('background-color');
  });

  it('keeps the link when the address was typed without https://', () => {
    expectRealButton(compileBlocksForEmail([{ ...broken, buttonLabel: 'Ir', buttonUrl: 'www.site.com.br' }]), 'Ir', 'https://www.site.com.br');
  });

  it('uses only what classic Outlook understands', () => {
    const html = compileBlocksForEmail([{ ...broken, buttonRadius: 20, buttonBorderWidth: 2, buttonBorderColor: '#000000' }]);
    // Word drops any inline declaration marked !important, which left a blue underlined link.
    const inline = Array.from(parse(html).querySelectorAll('[style]')).map((el) => el.getAttribute('style')).join(';');
    expect(inline).not.toContain('!important');
    expect(html).toMatch(/mso-padding-alt:14px 28px/);
    expect(html).not.toContain('v:roundrect');
    expect(html).toContain('border:2px solid #000000');
  });

  it('supports full width, rich labels and merge variables', () => {
    const html = compileBlocksForEmail([{ id: 'b', type: 'button', buttonLabel: 'Ver <b>boleto</b> de {{nome}}', buttonUrl: '{{var1}}', buttonWidth: 'full' }]);
    expect(html).toContain('Ver <b>boleto</b> de {{nome}}');
    expect(html).toContain('href="{{var1}}"');
    expect(html).toMatch(/class="btn btn-full" style="display:block/);
  });
});
