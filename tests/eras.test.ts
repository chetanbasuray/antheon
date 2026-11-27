import { describe, expect, it } from 'vitest';
import { EraScheduler, eraLogEntry, pickUnlock } from '../src/ai/eras';
import type { EraResult, LogEntry } from '../src/types';

const flush = () => new Promise(r => setTimeout(r, 0));
const result: EraResult = { title: 'T', chronicle: 'C', ageName: 'Age of Crumbs', unlock: 'sugar_temple', prophecy: 'P' };
const entry = (i: number): LogEntry => ({ at: i, speech: `line ${i}`, source: 'local', events: '1 squish' });

function setup(run?: (log: LogEntry[]) => Promise<EraResult>) {
  let t = 0; let online = true;
  const runs: LogEntry[][] = []; const eras: EraResult[] = [];
  const s = new EraScheduler({
    eraMs: 300000,
    run: run ?? (async log => { runs.push(log); return result; }),
    onEra: r => eras.push(r),
    isOnline: () => online,
    now: () => t,
  });
  return { s, runs, eras, setT: (v: number) => { t = v; }, setOnline: (v: boolean) => { online = v; } };
}

describe('EraScheduler', () => {
  it('fires an era after eraMs', async () => {
    const x = setup();
    x.setT(299999); await x.s.tick(); expect(x.eras).toHaveLength(0);
    x.setT(300000); await x.s.tick(); expect(x.eras).toHaveLength(1);
  });

  it('fires a single era after a long gap', async () => {
    const x = setup();
    x.setT(1800000); await x.s.tick(); await x.s.tick();
    expect(x.eras).toHaveLength(1);
  });

  it('queues while offline and resolves when online', async () => {
    const x = setup();
    x.setOnline(false); x.setT(300000); await x.s.tick();
    expect(x.runs).toHaveLength(0); expect(x.s.pendingCount()).toBe(1);
    x.setOnline(true); await x.s.tick();
    expect(x.eras).toHaveLength(1); expect(x.s.pendingCount()).toBe(0);
  });

  it('requeues an era whose request failed', async () => {
    let fail = true;
    const x = setup(async () => { if (fail) { fail = false; throw new Error('network'); } return result; });
    x.setT(300000); await x.s.tick();
    expect(x.eras).toHaveLength(0); expect(x.s.pendingCount()).toBe(1);
    x.setT(320000); await x.s.tick();
    expect(x.eras).toHaveLength(1);
  });

  it('caps the log at 60 entries', async () => {
    const x = setup();
    for (let i = 0; i < 100; i++) x.s.record(entry(i));
    x.setT(300000); await x.s.tick();
    expect(x.runs[0]).toHaveLength(60);
    expect(x.runs[0][59].at).toBe(99);
  });

  it('endNow makes an era due immediately', async () => {
    const x = setup();
    x.s.endNow(); await x.s.tick();
    expect(x.eras).toHaveLength(1);
  });

  it('starts the next era timer when an era completes', async () => {
    const x = setup();
    x.setT(300000); await x.s.tick();
    x.setT(500000); await x.s.tick(); expect(x.eras).toHaveLength(1);
    expect(x.s.msUntilNext()).toBe(100000);
  });

  it('does not run twice concurrently', async () => {
    let resolve!: (r: EraResult) => void; let n = 0;
    const x = setup(() => { n++; return new Promise(r => { resolve = r; }); });
    x.setT(300000); void x.s.tick(); void x.s.tick();
    expect(n).toBe(1);
    resolve(result); await flush();
    expect(x.eras).toHaveLength(1);
  });
});

describe('pickUnlock', () => {
  it('keeps an unused suggestion', () => { expect(pickUnlock([], 'cursor_idol')).toBe('cursor_idol'); });
  it('picks the first unused unlock when the suggestion is used', () => { expect(pickUnlock(['sugar_temple'], 'sugar_temple')).toBe('paperclip_monument'); });
  it('repeats the suggestion when all are used', () => {
    expect(pickUnlock(['paperclip_monument', 'sugar_temple', 'leaf_banners', 'crumb_pyramid', 'tunnel_cathedral', 'cursor_idol'], 'leaf_banners')).toBe('leaf_banners');
  });
});

describe('era log entry', () => {
  it('shows a finished era in the priest log as a cloud entry', () => {
    const e = eraLogEntry({ ...result, title: 'The Chronicle of Crumbs', verdict: 'fulfilled' }, 42);
    expect(e).toMatchObject({ at: 42, source: 'cloud' });
    expect(e.speech).toContain('The Chronicle of Crumbs');
    expect(e.events).toMatch(/chronicle/);
    expect(e.events).toContain('Age of Crumbs');
    expect(e.events).toContain('sugar temple');
    expect(e.events).toContain('fulfilled');
    expect(eraLogEntry(result, 1).events).not.toMatch(/prophecy/);
  });
});
