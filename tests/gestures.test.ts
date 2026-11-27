import { describe, expect, it } from 'vitest';
import { GestureDetector } from '../src/sim/gestures';
import type { EventKind } from '../src/types';

describe('GestureDetector', () => {
  it('detects a shake: 4 horizontal reversals within 1s', () => {
    const g = new GestureDetector(); const out: EventKind[] = [];
    [0, 100, 0, 100, 0, 100].forEach((x, i) => out.push(...g.push(x, 50, i * 150)));
    expect(out).toContain('cursor_shake');
  });
  it('does not call slow back-and-forth a shake', () => {
    const g = new GestureDetector(); const out: EventKind[] = [];
    [0, 100, 0, 100, 0, 100].forEach((x, i) => out.push(...g.push(x, 50, i * 600)));
    expect(out).not.toContain('cursor_shake');
  });
  it('fires rest once after 3s still, again only after moving', () => {
    const g = new GestureDetector(); const out: EventKind[] = [];
    for (let t = 0; t <= 7000; t += 500) out.push(...g.push(200, 200, t));
    expect(out.filter(e => e === 'cursor_rest')).toHaveLength(1);
    out.push(...g.push(400, 200, 7500));
    for (let t = 8000; t <= 11000; t += 500) out.push(...g.push(400, 200, t));
    expect(out.filter(e => e === 'cursor_rest')).toHaveLength(2);
  });
});
