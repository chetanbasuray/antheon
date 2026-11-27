import { describe, expect, it } from 'vitest';
import { HybridStats } from '../src/ai/stats';

describe('HybridStats', () => {
  it('counts replies per source and the on-device share of priest replies', () => {
    const s = new HybridStats();
    s.reply('local'); s.reply('local'); s.reply('local'); s.reply('cloud');
    s.reply('fallback');
    const v = s.view();
    expect(v.local).toBe(3);
    expect(v.cloud).toBe(1);
    expect(v.fallback).toBe(1);
    expect(v.localShare).toBeCloseTo(3 / 5);
  });

  it('averages latency per source, null when none', () => {
    const s = new HybridStats();
    s.latency('local', 800); s.latency('local', 1200); s.latency('cloud', 2000);
    const v = s.view();
    expect(v.localMs).toBe(1000);
    expect(v.cloudMs).toBe(2000);
    expect(new HybridStats().view().localMs).toBeNull();
  });

  it('counts eras and their latency separately from the priest', () => {
    const s = new HybridStats();
    s.era(3000); s.era(5000);
    const v = s.view();
    expect(v.eras).toBe(2);
    expect(v.eraMs).toBe(4000);
    expect(v.cloud).toBe(0);
  });

  it('share is 0 with no replies', () => {
    expect(new HybridStats().view().localShare).toBe(0);
  });
});

describe('gospel stats', () => {
  it('counts gospels and their average time', () => {
    const s = new HybridStats();
    expect(s.view()).toMatchObject({ gospels: 0, gospelMs: null });
    s.gospel(2000); s.gospel(4000);
    expect(s.view()).toMatchObject({ gospels: 2, gospelMs: 3000 });
  });
});
