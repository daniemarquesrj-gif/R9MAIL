/*
 * .eml file with the HTML and plain-text versions of the e-mail. `X-Unsent: 1` makes
 * Outlook open it as a new message ready to send instead of a received one.
 */

function toBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const wrap = (value: string): string => (value.match(/.{1,76}/g) || []).join('\r\n');

/** RFC 2047: headers are ASCII, so accents go in encoded words of up to 75 characters. */
export function encodeHeader(value: string): string {
  const clean = value.replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  const words: string[] = [];
  let chunk = '';
  for (const char of clean) {
    if (new TextEncoder().encode(chunk + char).length > 42) {
      words.push(chunk);
      chunk = '';
    }
    chunk += char;
  }
  if (chunk) words.push(chunk);
  return words.map((word) => `=?UTF-8?B?${toBase64(word)}?=`).join('\r\n ');
}

export function buildEml(input: { subject: string; html: string; text: string }): string {
  const boundary = 'r9mailer-alternative-boundary';
  const part = (type: string, content: string) => [
    `--${boundary}`,
    `Content-Type: ${type}; charset="utf-8"`,
    'Content-Transfer-Encoding: base64',
    '',
    wrap(toBase64(content)),
  ].join('\r\n');
  return [
    `Subject: ${encodeHeader(input.subject)}`,
    'X-Unsent: 1',
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    // The last part is the preferred one, so HTML goes after the text.
    part('text/plain', input.text),
    part('text/html', input.html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}
