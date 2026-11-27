import { describe, expect, it, vi } from 'vitest';
import type { GenerativeModel } from 'firebase/ai';
import { makePriestCall, toSource } from '../src/ai/priestClient';
import { makeEraRun } from '../src/ai/eraClient';
import { eraPrompt, priestPrompt } from '../src/ai/prompts';

const model = (text: () => string, inferenceSource?: string) =>
  ({ generateContent: vi.fn(async () => ({ response: { text, inferenceSource } })) }) as unknown as GenerativeModel;
const ctx = () => ({ ageName: 'Age of Crumbs', mood: 2, lastLines: ['Hail!'] });
const ev = [{ kind: 'cursor_shake' as const, at: 1 }];

describe('priest client', () => {
  it('maps on_device/in_cloud and missing inferenceSource', () => {
    expect(toSource('on_device')).toBe('local');
    expect(toSource('in_cloud')).toBe('cloud');
    expect(toSource(undefined)).toBe('unknown');
  });

  it('returns the validated reply with its source', async () => {
    const call = makePriestCall(model(() => '{"speech":"Hail","action":"worship","moodDelta":1}', 'on_device'), ctx);
    expect(await call(ev)).toEqual({ reply: { speech: 'Hail', action: 'worship', moodDelta: 1 }, source: 'local' });
  });

  it('sends the latest sigil drawing as an image part, plain text otherwise', async () => {
    const m = model(() => '{"speech":"A circle!","action":"worship","moodDelta":1}', 'on_device');
    await makePriestCall(m, ctx)([{ kind: 'sigil', at: 1, image: 'AAAA' }, { kind: 'sigil', at: 2, image: 'BBBB' }]);
    const sent = (m.generateContent as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(sent[0].text).toContain('sigil');
    expect(sent[1]).toEqual({ type: 'inlineData', inlineData: { mimeType: 'image/png', data: 'BBBB' } });
    await makePriestCall(m, ctx)(ev);
    expect(typeof (m.generateContent as ReturnType<typeof vi.fn>).mock.calls[1][0]).toBe('string');
  });

  it('falls back to a canned reply on invalid JSON', async () => {
    const r = await makePriestCall(model(() => 'blah', 'in_cloud'), ctx)(ev);
    expect(r.source).toBe('fallback');
    expect(r.reply.action).toBe('ignore');
  });

  it('treats a safety-blocked response as fallback', async () => {
    const r = await makePriestCall(model(() => { throw new Error('blocked: SAFETY'); }, 'in_cloud'), ctx)(ev);
    expect(r.source).toBe('fallback');
  });

  it('lets request errors through so the queue can back off', async () => {
    const m = { generateContent: vi.fn(async () => { throw Object.assign(new Error('429'), { status: 429 }); }) } as unknown as GenerativeModel;
    await expect(makePriestCall(m, ctx)(ev)).rejects.toThrow('429');
  });
});

describe('era run', () => {
  const good = { title: 'T', chronicle: 'word '.repeat(300), ageName: 'Age of Sugar', unlock: 'sugar_temple', prophecy: 'P' };
  const log = [{ at: 1, speech: 'Hail', source: 'local' as const, events: '1 shake' }];

  it('returns a valid era with the chronicle capped at 250 words', async () => {
    const r = await makeEraRun(model(() => JSON.stringify(good)), () => 'Age of Crumbs')(log);
    expect(r.unlock).toBe('sugar_temple');
    expect(r.chronicle.split(/\s+/)).toHaveLength(250);
  });

  it('throws on an unknown unlock', async () => {
    await expect(makeEraRun(model(() => JSON.stringify({ ...good, unlock: 'death_star' })), () => 'A')(log)).rejects.toThrow();
  });

  it('keeps a valid prophecy verdict and drops an invalid one', async () => {
    const ok = await makeEraRun(model(() => JSON.stringify({ ...good, verdict: 'fulfilled' })), () => 'A')(log);
    expect(ok.verdict).toBe('fulfilled');
    const bad = await makeEraRun(model(() => JSON.stringify({ ...good, verdict: 'maybe' })), () => 'A')(log);
    expect(bad.verdict).toBeUndefined();
  });

  it('passes the last prophecy to the scribe to judge', async () => {
    const m = model(() => JSON.stringify(good));
    await makeEraRun(m, () => 'A', () => 'The idol shall fall')(log);
    const prompt = (m.generateContent as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(prompt).toContain('The idol shall fall');
    expect(prompt).toMatch(/verdict/);
  });

  it('throws on an empty field', async () => {
    await expect(makeEraRun(model(() => JSON.stringify({ ...good, title: ' ' })), () => 'A')(log)).rejects.toThrow();
  });
});

describe('prompts', () => {
  it('keep the faith ant-made and the priest prompt short', () => {
    const p = priestPrompt(ctx(), ev);
    expect(p).toMatch(/never.*real-world religion/i);
    expect(p).toContain('1 shake');
    expect(p.split(/\s+/).length).toBeLessThanOrEqual(130);
    expect(eraPrompt('Age of Crumbs', [])).toMatch(/never.*real-world religion/i);
  });

  it('mention the prophecy only when there is one', () => {
    expect(priestPrompt({ ...ctx(), prophecy: 'The idol shall fall' }, ev)).toContain('The idol shall fall');
    expect(priestPrompt(ctx(), ev)).not.toMatch(/prophecy/i);
    expect(eraPrompt('A', [])).not.toMatch(/verdict/);
  });
});
