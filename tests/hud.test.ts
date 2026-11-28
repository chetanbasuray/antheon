// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hud } from '../src/ui/hud';
import { gospelLogEntry } from '../src/ai/gospels';
import type { Gospel } from '../src/types';

vi.mock('../src/ui/hud.css', () => ({}));
const g: Gospel = { title: 'Book of Crumbs', gospel: 'And the god shook.', commandment: 'Fear the shaking hand', lines: 9 };

describe('gospel in the HUD', () => {
  let hud: Hud;
  beforeEach(() => {
    document.body.innerHTML = '';
    window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
    hud = new Hud(document.body);
  });
  const $ = (s: string) => document.querySelector(s) as HTMLElement;

  it('the banner falls and is gone once the fall ends', () => {
    hud.showGospel(g);
    const b = $('.gospel-banner');
    expect(b.hidden).toBe(false);
    expect(b.classList.contains('falling')).toBe(true);
    b.dispatchEvent(new Event('animationend'));
    expect(b.hidden).toBe(true);
  });

  it('a gospel log entry opens the gospel when clicked', () => {
    hud.addLog(gospelLogEntry(g, 1), g);
    ($('.log li') as HTMLElement).click();
    expect($('.scroll-overlay').hidden).toBe(false);
    expect($('.scroll').textContent).toContain('Fear the shaking hand');
  });

  it('meter rows still at 0 say when they will move', () => {
    hud.setStats({ local: 3, cloud: 0, fallback: 0, localShare: 1, localMs: 900, cloudMs: null, eras: 0, eraMs: null, gospels: 0, gospelMs: null });
    const t = $('.meter-rows').textContent!;
    expect(t).toMatch(/cloud priest: 0 · when Nano is missing/);
    expect(t).toMatch(/gospels: 0 · every 8–12 priest lines/);
    expect(t).toMatch(/chronicles written: 0 · when the era ends \(or press E\)/);
    expect(t).toMatch(/on-device priest: 3 · 0.9 s avg/);
  });
});
