import { describe, expect, it } from 'vitest';
import { cannedReply, validatePriestReply } from '../src/ai/priestReply';

describe('validatePriestReply', () => {
  it('accepts a valid reply', () => {
    expect(validatePriestReply({ speech: 'The Sky-God trembles!', action: 'flee', moodDelta: -1 }))
      .toEqual({ speech: 'The Sky-God trembles!', action: 'flee', moodDelta: -1 });
  });
  it('parses JSON strings', () => {
    expect(validatePriestReply('{"speech":"Hail","action":"worship","moodDelta":1}')?.action).toBe('worship');
  });
  it('rejects unknown actions and empty speech', () => {
    expect(validatePriestReply({ speech: 'x', action: 'launch_missiles', moodDelta: 0 })).toBeNull();
    expect(validatePriestReply({ speech: '', action: 'flee', moodDelta: 0 })).toBeNull();
    expect(validatePriestReply('not json')).toBeNull();
  });
  it('truncates speech to 140 chars and clamps mood', () => {
    const r = validatePriestReply({ speech: 'a'.repeat(300), action: 'celebrate', moodDelta: 9 })!;
    expect(r.speech.length).toBe(140); expect(r.moodDelta).toBe(2);
  });
  it('drops an invalid target', () => {
    expect(validatePriestReply({ speech: 'Hm', action: 'worship', target: 'moon', moodDelta: 0 })!.target).toBeUndefined();
  });
});

describe('cannedReply', () => {
  it('is an ignore with a squish line', () => {
    const r = cannedReply(['squish']); expect(r.action).toBe('ignore'); expect(r.speech.length).toBeGreaterThan(0);
  });
});
