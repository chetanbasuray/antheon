import { BLOCKLIST } from './blocklist';

const MAX_CHARS = 200;
const ILLEGIBLE = '~~~ illegible ~~~';
const BLOCK_RE = new RegExp(`\\b(${BLOCKLIST.join('|')})s?\\b`, 'gi');

/** Cleans player text before it is drawn on a tablet or sent to a model. */
export function sanitizeAltarText(input: string): string {
  const clean = input.replace(/\s+/g, ' ').trim().replace(BLOCK_RE, ILLEGIBLE);
  return clean.length > MAX_CHARS ? clean.slice(0, MAX_CHARS).trimEnd() : clean;
}

/** One tablet per 10 words. */
export function splitIntoTablets(text: string): string[] {
  const words = text.split(' ').filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += 10) out.push(words.slice(i, i + 10).join(' '));
  return out;
}
