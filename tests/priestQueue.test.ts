import { describe, expect, it } from 'vitest';
import { PriestQueue, summarizeEvents, type PriestCall } from '../src/ai/priestQueue';
import type { GameEvent, PriestReply, Source } from '../src/types';

const flush = () => new Promise(r => setTimeout(r, 0));
const reply: PriestReply = { speech: 'Hail', action: 'worship', moodDelta: 1 };
const ev = (kind: GameEvent['kind'], at = 0): GameEvent => ({ kind, at });

function setup(impl?: PriestCall) {
  let t = 0;
  const calls: GameEvent[][] = [];
  const replies: { r: PriestReply; s: Source; events: GameEvent[] }[] = [];
  let resolveNext: ((v: { reply: PriestReply; source: Source }) => void) | null = null;
  const call: PriestCall = impl ?? (events => { calls.push(events); return new Promise(res => { resolveNext = res; }); });
  const q = new PriestQueue(call, (r, s, events) => replies.push({ r, s, events }), () => t);
  return { q, calls, replies, setT: (v: number) => { t = v; }, resolve: (source: Source) => resolveNext!({ reply, source }) };
}

describe('PriestQueue', () => {
  it('coalesces events while a call is in flight', async () => {
    const s = setup();
    s.q.push(ev('squish'));
    s.q.push(ev('cursor_shake')); s.q.push(ev('cursor_shake')); s.q.push(ev('tablet'));
    expect(s.calls).toHaveLength(1);
    s.resolve('local'); await flush();
    s.q.tick();
    expect(s.calls).toHaveLength(2);
    expect(s.calls[1]).toHaveLength(3);
  });

  it('waits 6s after a cloud reply before the next call', async () => {
    const s = setup();
    s.q.push(ev('squish')); s.resolve('cloud'); await flush();
    s.setT(1000); s.q.push(ev('squish')); s.q.tick();
    expect(s.calls).toHaveLength(1);
    s.setT(6000); s.q.tick();
    expect(s.calls).toHaveLength(2);
  });

  it('waits 6s after a blocked or invalid (fallback) reply too', async () => {
    const s = setup();
    s.q.push(ev('squish')); s.resolve('fallback'); await flush();
    s.setT(2000); s.q.push(ev('cursor_near'));
    expect(s.calls).toHaveLength(1);
    s.setT(6000); s.q.tick();
    expect(s.calls).toHaveLength(2);
  });

  it('waits 6s after a failed call before trying again', async () => {
    let n = 0;
    const s = setup(() => { n++; return Promise.reject(new Error('503')); });
    s.q.push(ev('squish')); await flush();
    s.setT(2000); s.q.push(ev('cursor_near')); await flush();
    expect(n).toBe(1);
    s.setT(6000); s.q.tick(); await flush();
    expect(n).toBe(2);
  });

  it('does not wait after a local reply', async () => {
    const s = setup();
    s.q.push(ev('squish')); s.resolve('local'); await flush();
    s.setT(10); s.q.push(ev('squish'));
    expect(s.calls).toHaveLength(2);
  });

  it('uses canned fallback for 60s after a 429', async () => {
    let n = 0;
    const s = setup(() => { n++; return Promise.reject({ status: 429 }); });
    s.q.push(ev('squish')); await flush();
    expect(s.replies.at(-1)!.s).toBe('fallback');
    s.setT(30000); s.q.push(ev('tablet'));
    expect(n).toBe(1);
    expect(s.replies.at(-1)!.s).toBe('fallback');
    s.setT(60001); s.q.push(ev('tablet')); await flush();
    expect(n).toBe(2);
  });

  it('gives one canned fallback on any other failure', async () => {
    const s = setup(() => Promise.reject(new Error('offline')));
    s.q.push(ev('squish')); await flush();
    expect(s.replies).toHaveLength(1);
    expect(s.replies[0].s).toBe('fallback');
    expect(s.replies[0].r.action).toBe('ignore');
  });

  it('does not call while an era is busy', () => {
    const s = setup();
    s.q.setEraBusy(true); s.q.push(ev('squish')); s.q.tick();
    expect(s.calls).toHaveLength(0);
    s.q.setEraBusy(false); s.q.tick();
    expect(s.calls).toHaveLength(1);
  });

  it('keeps the pending batch bounded', async () => {
    const s = setup();
    s.q.push(ev('squish'));
    for (let i = 0; i < 500; i++) s.q.push(ev('cursor_near', i));
    s.resolve('local'); await flush(); s.q.tick();
    expect(s.calls[1].length).toBeLessThanOrEqual(20);
  });
});

it('summarizes events', () => {
  expect(summarizeEvents([ev('cursor_shake'), ev('cursor_shake', 1), ev('squish', 2)])).toBe('2 shakes, 1 squish');
  expect(summarizeEvents([ev('sigil')])).toBe('1 sigil drawn in the sky');
});
