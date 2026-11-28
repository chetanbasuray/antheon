// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSave, writeSave } from '../src/persist';

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

describe('persist', () => {
  it('returns null when nothing is saved', () => { expect(loadSave()).toBeNull(); });
  it('returns null for corrupt saves', () => { localStorage.setItem('antheon-save', '{oops'); expect(loadSave()).toBeNull(); });
  it('returns null for a save of the wrong shape', () => { localStorage.setItem('antheon-save', '{"ages":3}'); expect(loadSave()).toBeNull(); });
  it('round-trips a save', () => { writeSave({ ages: [], mood: 3, gospels: [] }); expect(loadSave()).toEqual({ ages: [], mood: 3, gospels: [] }); });
  it('keeps gospels, and old saves without gospels still load', () => {
    const g = { title: 'T', gospel: 'G', commandment: 'C', lines: 8 };
    writeSave({ ages: [], mood: 1, gospels: [g] });
    expect(loadSave()?.gospels).toEqual([g]);
    localStorage.setItem('antheon-save', '{"ages":[],"mood":2}');
    expect(loadSave()?.gospels).toEqual([]);
    localStorage.setItem('antheon-save', '{"ages":[],"mood":2,"gospels":"x"}');
    expect(loadSave()?.gospels).toEqual([]);
  });
  it('survives a throwing localStorage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    expect(loadSave()).toBeNull();
    expect(() => writeSave({ ages: [], mood: 0, gospels: [] })).not.toThrow();
  });
});
