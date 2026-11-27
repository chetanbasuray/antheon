import { describe, expect, it } from 'vitest';
import { sanitizeAltarText, splitIntoTablets } from '../src/sim/altar';

describe('altar', () => {
  it('caps altar text at 200 chars', () => { expect(sanitizeAltarText('word '.repeat(500)).length).toBeLessThanOrEqual(200); });
  it('hides blocklisted words', () => { expect(sanitizeAltarText('hello BADWORD there')).toBe('hello ~~~ illegible ~~~ there'); });
  it('collapses whitespace', () => { expect(sanitizeAltarText('  a \n\t b  ')).toBe('a b'); });
  it('splits into 10-word tablets', () => { expect(splitIntoTablets(Array(23).fill('w').join(' '))).toHaveLength(3); });
});
