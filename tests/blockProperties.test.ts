import { describe, expect, it } from 'vitest';
import { sanitizeBlockPropertyUpdate } from '../src/data/blockProperties';

describe('block property system', () => {
  it('completes addresses typed without https:// instead of discarding them', () => {
    expect(sanitizeBlockPropertyUpdate({ buttonUrl: 'www.site.com.br/matricula' }).buttonUrl).toBe('https://www.site.com.br/matricula');
    expect(sanitizeBlockPropertyUpdate({ buttonUrl: 'contato@site.com.br' }).buttonUrl).toBe('mailto:contato@site.com.br');
    expect(sanitizeBlockPropertyUpdate({ buttonUrl: '{{var1}}' }).buttonUrl).toBe('{{var1}}');
    expect(sanitizeBlockPropertyUpdate({ buttonUrl: '' }).buttonUrl).toBe('');
  });

  it('sanitizes URLs, colors and numeric ranges before state mutation', () => {
    const safe = sanitizeBlockPropertyUpdate({
      buttonUrl: 'javascript:alert(1)',
      textColor: 'red; color:expression(alert(1))',
      fontSizePx: 999,
      lineHeight: 9,
      text: 'Olá {{nome}}',
    });

    expect(safe.buttonUrl).toBeUndefined();
    expect(safe.textColor).toBeUndefined();
    expect(safe.fontSizePx).toBe(72);
    expect(safe.lineHeight).toBe('3');
    expect(safe.text).toBe('Olá {{nome}}');
  });
});
