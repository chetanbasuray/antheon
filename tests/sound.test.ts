// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { Sound } from '../src/sound';

describe('Sound', () => {
  beforeEach(() => localStorage.clear());

  it('remembers mute across sessions', () => {
    const s = new Sound();
    expect(s.muted).toBe(false);
    s.toggle();
    expect(new Sound().muted).toBe(true);
  });

  it('is silent and harmless without Web Audio (jsdom, old browsers)', () => {
    const s = new Sound();
    expect(() => { s.start(); s.play('chime'); s.play('rumble'); s.toggle(); }).not.toThrow();
  });
});
