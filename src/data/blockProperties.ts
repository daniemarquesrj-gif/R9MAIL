import type { EmailBlock } from '../types';
import { normalizeLinkInput, sanitizeUrl, splitButtonLabel } from '../utils/security';
import { NUMBER_RANGES, normalizeColumns } from '../utils/blockNormalizer';

const URL_KEYS = new Set<keyof EmailBlock>(['buttonUrl', 'imageLink', 'instagramUrl', 'whatsappUrl', 'linkedinUrl', 'facebookUrl', 'websiteUrl', 'youtubeUrl', 'tiktokUrl', 'twitterUrl']);
const COLOR_KEYS = new Set<keyof EmailBlock>([
  'textColor', 'bgColor', 'headerBgColor', 'headerTextColor', 'headerSubtitleColor',
  'buttonBgColor', 'buttonTextColor', 'couponBgColor', 'couponBorderColor', 'dividerColor', 'footerBgColor', 'footerTextColor',
  'buttonBorderColor', 'socialColor',
]);

function normalizeColor(value: string): string | null {
  const trimmed = value.trim();
  if (/^#[0-9a-f]{3,8}$/i.test(trimmed) || /^(rgb|rgba|hsl|hsla)\([^)]{1,80}\)$/i.test(trimmed)) return trimmed;
  return null;
}

function normalizeUrl(value: string): string | null {
  const completed = normalizeLinkInput(value);
  if (!completed) return '';
  return sanitizeUrl(completed, 'href') || null;
}

/** Address ready to store, '' when cleared, or null when it can't be used as a link. */
export const normalizeLinkValue = normalizeUrl;

/** Colors that can be cleared, going back to the default of the block. */
const CLEARABLE_COLORS = new Set<keyof EmailBlock>(['bgColor', 'buttonBorderColor', 'socialColor', 'couponBorderColor']);

export function sanitizeBlockPropertyUpdate(updatedProps: Partial<Omit<EmailBlock, 'lineHeight'> & { lineHeight?: string | number }>): Partial<EmailBlock> {
  const result: Partial<EmailBlock> = {};
  for (const [rawKey, rawValue] of Object.entries(updatedProps)) {
    const key = rawKey as keyof EmailBlock;
    if (key === 'id' || key === 'type') continue;

    if (URL_KEYS.has(key)) {
      const value = String(rawValue ?? '');
      const normalized = normalizeUrl(value);
      if (normalized !== null) (result as Record<string, unknown>)[key] = normalized;
      continue;
    }

    if (COLOR_KEYS.has(key)) {
      if (!rawValue && CLEARABLE_COLORS.has(key)) {
        (result as Record<string, unknown>)[key] = undefined;
        continue;
      }
      const normalized = normalizeColor(String(rawValue ?? ''));
      if (normalized) (result as Record<string, unknown>)[key] = normalized;
      continue;
    }

    if (key in NUMBER_RANGES) {
      if (rawValue === undefined) {
        (result as Record<string, unknown>)[key] = undefined;
        continue;
      }
      const value = Number(rawValue);
      if (Number.isFinite(value)) {
        const [min, max] = NUMBER_RANGES[key as keyof typeof NUMBER_RANGES];
        (result as Record<string, unknown>)[key] = Math.max(min, Math.min(max, value));
      }
      continue;
    }

    if (key === 'buttonLabel') {
      // Enforced here as well so no editing path can put a link inside the button.
      const { label, href } = splitButtonLabel(rawValue);
      result.buttonLabel = label;
      if (href) result.buttonUrl = href;
      continue;
    }

    if (key === 'columns') {
      result.columns = normalizeColumns(rawValue).map((cell) => ({
        ...cell,
        imageUrl: cell.imageUrl ? sanitizeUrl(cell.imageUrl, 'src') : cell.imageUrl,
        imageLink: cell.imageLink ? normalizeUrl(cell.imageLink) || '' : cell.imageLink,
        buttonUrl: cell.buttonUrl ? normalizeUrl(cell.buttonUrl) || '' : cell.buttonUrl,
      }));
      continue;
    }

    if (key === 'lineHeight') {
      const value = Number(rawValue);
      if (Number.isFinite(value)) result.lineHeight = String(Math.max(1, Math.min(3, value)));
      continue;
    }

    (result as Record<string, unknown>)[key] = rawValue;
  }
  return result;
}
