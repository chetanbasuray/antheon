import { describe, expect, it } from 'vitest';
import { Colony } from '../src/sim/colony';

const nest = { x: 640, y: 600 };
const alive = (c: Colony) => c.ants.filter(a => a.alive);

describe('Colony', () => {
  it('starts with 50 living ants', () => {
    expect(alive(new Colony(1))).toHaveLength(50);
  });

  it('shake reflex makes nearby ants flee immediately', () => {
    const c = new Colony(1);
    const cursor = { x: 400, y: 300 };
    const [near, far] = c.ants;
    Object.assign(near, { x: 450, y: 300, state: 'wander' });
    Object.assign(far, { x: 900, y: 300, state: 'wander' });
    c.reflex('cursor_shake', cursor);
    expect(near.state).toBe('flee');
    expect(far.state).toBe('wander');
  });

  it('squish reflex makes ants within 120 px mourn', () => {
    const c = new Colony(1);
    const [near, far] = c.ants;
    Object.assign(near, { x: 500, y: 400, state: 'wander' });
    Object.assign(far, { x: 700, y: 400, state: 'wander' });
    c.reflex('squish', { x: 450, y: 400 });
    expect(near.state).toBe('mourn');
    expect(far.state).toBe('wander');
  });

  it('applyAction worship then returns to wander after duration', () => {
    const c = new Colony(1);
    c.applyAction('worship', 'cursor');
    expect(alive(c).every(a => a.state === 'worship')).toBe(true);
    c.step(6001, { nest, cursor: { x: 300, y: 200 } });
    expect(alive(c).every(a => a.state === 'wander')).toBe(true);
  });

  it('maps priest actions to ant states', () => {
    const c = new Colony(1);
    c.applyAction('mass_prayer');
    expect(c.ants[0].state).toBe('worship');
    c.applyAction('build_shrine');
    expect(c.ants[0].state).toBe('build');
    c.applyAction('declare_heresy');
    expect(c.ants[0].state).toBe('heresy');
  });

  it('ignore changes nothing', () => {
    const c = new Colony(1);
    c.applyAction('celebrate');
    const before = c.ants.map(a => a.state);
    c.applyAction('ignore');
    expect(c.ants.map(a => a.state)).toEqual(before);
  });

  it('squishAt kills the nearest ant within radius', () => {
    const c = new Colony(1);
    for (const a of c.ants) Object.assign(a, { x: 100, y: 600 });
    const [a, b] = c.ants;
    Object.assign(a, { x: 805, y: 400 });
    Object.assign(b, { x: 812, y: 400 });
    const hit = c.squishAt(800, 400);
    expect(hit).toBe(a);
    expect(a.alive).toBe(false);
    expect(b.alive).toBe(true);
    expect(c.squishAt(300, 100)).toBeNull();
  });

  it('clamps mood to -10..10', () => {
    const c = new Colony(1);
    c.addMood(50);
    expect(c.mood).toBe(10);
    c.addMood(-50);
    expect(c.mood).toBe(-10);
  });

  it('hatches ants back up to 50', () => {
    const c = new Colony(1);
    for (const a of c.ants) a.alive = false;
    c.step(10_000, { nest });
    expect(alive(c)).toHaveLength(1);
    c.step(490_000, { nest });
    expect(alive(c)).toHaveLength(50);
  });

  it('keeps ants inside the world', () => {
    const c = new Colony(3);
    for (let i = 0; i < 600; i++) c.step(50, { nest, cursor: { x: 0, y: 0 } });
    for (const a of alive(c)) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x).toBeLessThanOrEqual(1280);
      expect(a.y).toBeGreaterThanOrEqual(216);
      expect(a.y).toBeLessThanOrEqual(720);
    }
  });
});
