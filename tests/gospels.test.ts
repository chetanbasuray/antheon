import { describe, expect, it, vi } from 'vitest';
import type { GenerativeModel } from 'firebase/ai';
import { GospelScheduler, gospelLogEntry, makeGospelRun } from '../src/ai/gospels';
import { gospelPrompt, priestPrompt } from '../src/ai/prompts';
import type { Gospel, LogEntry } from '../src/types';

const flush = () => new Promise(r => setTimeout(r, 0));
const line = (i: number): LogEntry => ({ at: i, speech: `line ${i}`, source: 'local', events: '1 shake' });
const gospel: Gospel = { title: 'Book of Crumbs', gospel: 'And the god shook.', commandment: 'Fear the shaking hand', lines: 0 };

function setup(run?: (lines: LogEntry[]) => Promise<Gospel>, roll = 0) {
  let t = 0; let online = true;
  const sent: LogEntry[][] = []; const got: Gospel[] = [];
  const s = new GospelScheduler({
    run: run ?? (async lines => { sent.push(lines); return { ...gospel, lines: lines.length }; }),
    onGospel: g => got.push(g),
    isOnline: () => online,
    now: () => t,
    rng: () => roll,
  });
  const feed = async (from: number, n: number) => { for (let i = from; i < from + n; i++) { s.record(line(i)); void s.tick(); await flush(); } };
  return { s, sent, got, feed, setT: (v: number) => { t = v; }, setOnline: (v: boolean) => { online = v; } };
}

describe('GospelScheduler', () => {
  it('sends each batch of 8 to 12 priest lines to the heavens', async () => {
    const { sent, got, feed } = setup(undefined, 0); // gap 8
    await feed(0, 7);
    expect(sent).toHaveLength(0);
    await feed(7, 1);
    expect(sent).toHaveLength(1);
    expect(sent[0].map(e => e.at)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(got[0].lines).toBe(8);
    await feed(8, 8);
    expect(sent[1].map(e => e.at)).toEqual([8, 9, 10, 11, 12, 13, 14, 15]);
  });

  it('uses a batch of 12 at the top of the random range', async () => {
    const { sent, feed } = setup(undefined, 0.99);
    await feed(0, 11);
    expect(sent).toHaveLength(0);
    await feed(11, 1);
    expect(sent[0]).toHaveLength(12);
  });

  it('while offline keeps every line and sends them all once back online', async () => {
    const { s, sent, feed, setOnline } = setup(undefined, 0);
    setOnline(false);
    await feed(0, 20);
    expect(sent).toHaveLength(0);
    setOnline(true);
    await s.tick(); await flush();
    expect(sent[0]).toHaveLength(20);
  });

  it('keeps the batch and retries later when the request fails', async () => {
    let fail = true;
    const sent: number[] = [];
    const { s, feed, setT } = setup(async lines => { if (fail) throw new Error('429'); sent.push(lines.length); return gospel; }, 0);
    await feed(0, 8);
    fail = false;
    await s.tick(); await flush();
    expect(sent).toEqual([]); // still backing off
    setT(20000);
    await s.tick(); await flush();
    expect(sent).toEqual([8]);
  });

  it('reports a failed request so it is not silent', async () => {
    const fails: number[] = [];
    const s = new GospelScheduler({ run: async () => { throw new Error('429'); }, onGospel: () => {}, onFail: n => fails.push(n), isOnline: () => true, now: () => 0, rng: () => 0 });
    for (let i = 0; i < 8; i++) s.record(line(i));
    await s.tick(); await flush();
    expect(fails).toEqual([8]);
  });

  it('gives up on a request that hangs and retries later', async () => {
    vi.useFakeTimers();
    try {
      let t = 0; const fails: number[] = [];
      const s = new GospelScheduler({ run: () => new Promise<Gospel>(() => {}), onGospel: () => {}, onFail: n => fails.push(n), isOnline: () => true, now: () => t, rng: () => 0 });
      for (let i = 0; i < 8; i++) s.record(line(i));
      const p = s.tick();
      await vi.advanceTimersByTimeAsync(45000);
      await p;
      expect(fails).toEqual([8]);
      expect(s.isRunning()).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it('never runs two requests at once', async () => {
    let release!: () => void;
    const run = vi.fn(() => new Promise<Gospel>(r => { release = () => r(gospel); }));
    const { s, feed } = setup(run, 0);
    await feed(0, 9);
    await s.tick();
    expect(run).toHaveBeenCalledTimes(1);
    release(); await flush();
  });
});

describe('gospel run', () => {
  const model = (text: string) => ({ generateContent: vi.fn(async () => ({ response: { text: () => text } })) }) as unknown as GenerativeModel;

  it('returns a valid gospel with the number of lines it was made from', async () => {
    const m = model(JSON.stringify({ title: 'T', gospel: 'word '.repeat(200), commandment: 'C' }));
    const g = await makeGospelRun(m, () => 'Age of Crumbs')([line(1), line(2)]);
    expect(g.lines).toBe(2);
    expect(g.gospel.split(/\s+/)).toHaveLength(80);
    const prompt = (m.generateContent as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(prompt).toContain('line 2');
  });

  it('throws on a missing field so the batch is retried', async () => {
    await expect(makeGospelRun(model(JSON.stringify({ title: 'T', gospel: 'G' })), () => 'A')([line(1)])).rejects.toThrow();
  });
});

describe('gospel prompts and log', () => {
  it('keep the faith ant-made', () => {
    expect(gospelPrompt('A', [line(1)])).toMatch(/never.*real-world religion/i);
  });

  it('the priest follows the latest commandment only when there is one', () => {
    const ctx = { ageName: 'A', mood: 0, lastLines: [] };
    expect(priestPrompt({ ...ctx, commandment: 'Fear the shaking hand' }, [{ kind: 'cursor_rest', at: 1 }])).toContain('Fear the shaking hand');
    expect(priestPrompt(ctx, [{ kind: 'cursor_rest', at: 1 }])).not.toMatch(/gospel/i);
  });

  it('shows a gospel in the priest log as a cloud entry', () => {
    const e = gospelLogEntry({ ...gospel, lines: 9 }, 5);
    expect(e).toMatchObject({ at: 5, source: 'cloud' });
    expect(e.speech).toContain('Book of Crumbs');
    expect(e.events).toContain('9 priest lines');
  });
});
