import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { STARTER_TEMPLATES } from '../src/data/starterTemplates';
import { useEditorHistory } from '../src/hooks/useEditorHistory';
import type { EmailBlock, EmailData } from '../src/types';
import { normalizeBlocks } from '../src/utils/blockNormalizer';
import { DEFAULT_BRAND_KIT } from '../src/utils/brandKit';
import { runEmailChecklist } from '../src/utils/emailChecklist';
import { compileBlocksForEmail, minifyEmailHtml } from '../src/utils/emailCompiler';
import { buildEml, encodeHeader } from '../src/utils/emlBuilder';
import { parseHtmlToBlocks } from '../src/utils/htmlParser';
import { compilePlainText } from '../src/utils/plainTextCompiler';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const data = (patch: Partial<EmailData> = {}): EmailData => ({
  headerTitle: '', greeting: '', buttonText: '', buttonUrl: '', bodyText: '', primaryColor: '#003bb3', activeTemplateId: '', subject: 'Assunto', preheader: 'Prévia', ...patch,
});
const decode = (value: string) => new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\s/g, '')), (char) => char.charCodeAt(0)));

describe('.eml file', () => {
  it('carries both versions and survives accents', () => {
    const eml = buildEml({ subject: 'Matrícula: até sexta', html: '<p>Olá, ação</p>', text: 'Olá, ação' });
    const parts = eml.split('--r9mailer-alternative-boundary');
    expect(parts[1]).toContain('text/plain');
    expect(parts[2]).toContain('text/html');
    expect(decode(parts[2].split('\r\n\r\n')[1])).toBe('<p>Olá, ação</p>');
    expect(eml.split('\r\n').every((line) => line.length <= 78 || line.startsWith('Subject'))).toBe(true);
  });

  it('encodes the subject and blocks header injection', () => {
    const header = encodeHeader('Olá\r\nBcc: x@y.com');
    expect(header).not.toMatch(/\r\nBcc/);
    expect(header).toMatch(/^=\?utf-8\?B\?/i);
    expect(encodeHeader('Plain subject')).toBe('Plain subject');
  });
});

describe('starter templates', () => {
  it.each(STARTER_TEMPLATES.map((starter) => [starter.name, starter] as const))('%s is valid and only asks for what the user must fill in', (_name, starter) => {
    const built = starter.build(DEFAULT_BRAND_KIT);
    expect(normalizeBlocks(built.blocks)).toHaveLength(built.blocks.length);
    expect(new Set(built.blocks.map((block) => block.id)).size).toBe(built.blocks.length);
    expect(built.data.subject).toBeTruthy();
    const issues = runEmailChecklist(built.blocks, data(built.data), compileBlocksForEmail(built.blocks, built.data));
    issues.filter((issue) => issue.severity === 'error').forEach((issue) => expect(issue.title).toMatch(/link|imagem/i));
  });
});

describe('unsubscribe check', () => {
  const issuesFor = (footerText: string) => {
    const blocks: EmailBlock[] = [{ id: 'f', type: 'footer', footerText }];
    return runEmailChecklist(blocks, data(), compileBlocksForEmail(blocks, data())).map((issue) => issue.title);
  };
  it.each(['Para não receber mais, responda SAIR.', 'Se não quiser mais receber, avise.', '<a href="https://a.com.br/s">Descadastrar</a>', 'Clique para cancelar sua inscrição'])('accepts "%s"', (text) => {
    expect(issuesFor(text)).not.toContain('O rodapé não diz como deixar de receber');
  });
  it('warns when there is no way out', () => {
    expect(issuesFor('© 2026 Empresa')).toContain('O rodapé não diz como deixar de receber');
  });
});

describe('plain text', () => {
  it('includes the whole coupon and every social network', () => {
    const text = compilePlainText([
      { id: 'c', type: 'coupon', couponTitle: 'Presente', couponCode: 'ABC', couponDiscount: '30%', couponExpiry: 'Até sexta' },
      { id: 's', type: 'social', tiktokUrl: 'https://tiktok.com/@x', youtubeUrl: 'https://youtube.com/@x' },
    ]);
    ['Presente', 'Cupom: ABC', '30%', 'Até sexta', 'tiktok.com/@x', 'youtube.com/@x'].forEach((part) => expect(text).toContain(part));
  });
});

describe('lean HTML', () => {
  it('is smaller, has no editor attributes and can still be imported', () => {
    const { blocks } = STARTER_TEMPLATES[0].build(DEFAULT_BRAND_KIT);
    blocks.filter((block) => block.type === 'button').forEach((block) => { block.buttonUrl = 'https://a.com.br/x'; });
    const lean = minifyEmailHtml(compileBlocksForEmail(blocks, data(), { markers: false }));
    expect(lean.length).toBeLessThan(compileBlocksForEmail(blocks, data()).length);
    expect(lean).not.toMatch(/data-(?:block|inline)/);
    expect(lean).toContain('<!--[if mso]>');
    expect(parseHtmlToBlocks(lean).some((block) => block.type === 'button' && block.buttonUrl === 'https://a.com.br/x')).toBe(true);
  });
});

describe('importing images and menus', () => {
  it('keeps a centered logo centered, with its space', () => {
    const [logo] = parseHtmlToBlocks('<table width="600" align="center"><tr><td align="center" style="padding:20px 25px 30px"><table><tr><td style="width:180px"><img src="https://a.com.br/logo.png" width="180" style="width:100%"></td></tr></table></td></tr><tr><td><p>Texto</p></td></tr></table>');
    expect(logo).toMatchObject({ imageUrl: 'https://a.com.br/logo.png', alignment: 'center', imageWidthPx: 180, paddingTop: 20, paddingBottom: 30 });
  });

  it('separates menu links that only had padding between them', () => {
    const link = (label: string) => `<a href="https://a.com.br/${label}" style="display:inline-block;padding:15px 10px">${label}</a>`;
    const blocks = parseHtmlToBlocks(`<table width="600"><tr><td align="center"><div>${link('Home')} ${link('Blog')} ${link('Loja')}</div></td></tr></table>`);
    expect(blocks[0].text?.replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ')).toBe('Home | Blog | Loja');
  });
});

describe('undo history', () => {
  function mount() {
    let api!: ReturnType<typeof useEditorHistory<string>>;
    const Probe = () => { api = useEditorHistory('0'); return null; };
    const root = createRoot(document.createElement('div'));
    act(() => root.render(createElement(Probe)));
    const step = (name: 'undo' | 'redo') => { let result: string | null = null; act(() => { result = api[name](); }); return result; };
    return { get: () => api, step, unmount: () => act(() => root.unmount()) };
  }

  it('groups quick edits of one field and separates different fields', () => {
    vi.useFakeTimers();
    const { get, step, unmount } = mount();
    act(() => { get().push('a', 'text'); get().push('ab', 'text'); get().push('ab!', 'color'); });
    expect(step('undo')).toBe('ab');
    expect(step('undo')).toBe('0');
    expect(step('undo')).toBeNull();
    expect(step('redo')).toBe('ab');
    unmount();
    vi.useRealTimers();
  });

  it('drops the redo branch after a new edit', () => {
    const { get, step, unmount } = mount();
    act(() => { get().push('a'); get().push('b'); });
    step('undo');
    act(() => { get().push('c'); });
    expect(get().canRedo).toBe(false);
    expect(step('undo')).toBe('a');
    unmount();
  });
});
