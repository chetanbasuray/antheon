import { describe, expect, it, vi } from 'vitest';
import { makeRoutedCall } from '../src/ai/priestRouter';
import type { PriestCall } from '../src/ai/priestQueue';

const reply = { speech: 'Hail', action: 'worship' as const, moodDelta: 0 };
const fake = (source: 'local' | 'cloud') => vi.fn<PriestCall>(async () => ({ reply, source }));
const ev = [{ kind: 'cursor_rest' as const, at: 1 }];

describe('routed priest call', () => {
  it('asks the cloud after every 3 to 7 on-device replies', async () => {
    const local = fake('local'), cloud = fake('cloud');
    const rolls = [0, 0.99]; // gap 3, then gap 7
    const call = makeRoutedCall(local, cloud, () => true, () => rolls.shift() ?? 0);
    const seq: string[] = [];
    for (let i = 0; i < 12; i++) seq.push((await call(ev)).source);
    expect(seq).toEqual(['local', 'local', 'local', 'cloud', ...Array(7).fill('local'), 'cloud']);
  });

  it('stays on-device while offline', async () => {
    const local = fake('local'), cloud = fake('cloud');
    const call = makeRoutedCall(local, cloud, () => false, () => 0);
    for (let i = 0; i < 6; i++) await call(ev);
    expect(cloud).not.toHaveBeenCalled();
  });

  it('falls back to on-device when the cloud request fails', async () => {
    const local = fake('local');
    const cloud = vi.fn<PriestCall>(async () => { throw new Error('429'); });
    const call = makeRoutedCall(local, cloud, () => true, () => 0);
    for (let i = 0; i < 3; i++) await call(ev);
    expect((await call(ev)).source).toBe('local');
    expect(cloud).toHaveBeenCalledTimes(1);
    expect((await call(ev)).source).toBe('local'); // counter restarted: no retry storm
    expect(cloud).toHaveBeenCalledTimes(1);
  });

  it('does not count cloud answers from a device without Nano as on-device turns', async () => {
    const local = fake('cloud'), cloud = fake('cloud');
    const call = makeRoutedCall(local, cloud, () => true, () => 0);
    for (let i = 0; i < 6; i++) await call(ev);
    expect(cloud).not.toHaveBeenCalled();
  });
});
