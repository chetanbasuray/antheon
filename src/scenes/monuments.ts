import Phaser from 'phaser';
import type { Unlock } from '../types';
import { SURFACE_Y } from '../world';

type G = Phaser.GameObjects.Graphics;
const BASE_Y = SURFACE_Y - 18; // stands in the middle of the grass strip

/** Each drawer paints in local space: origin at the base centre, up is negative y. Returns its height. */
const DRAW: Record<Unlock, (g: G) => number> = {
  paperclip_monument(g) {
    g.fillStyle(0x6d6a63).fillRect(-26, -10, 52, 10);
    g.lineStyle(6, 0xc9ced6);
    g.strokeRoundedRect(-18, -128, 36, 118, 18);
    g.strokeRoundedRect(-10, -112, 20, 86, 10);
    g.lineStyle(2, 0xffffff, 0.6).lineBetween(-15, -110, -15, -30);
    return 130;
  },
  sugar_temple(g) {
    g.fillStyle(0xf6f1e4).lineStyle(1, 0xcfc6b2);
    for (let row = 0; row < 3; row++) {
      const w = 96 - row * 22;
      for (let x = -w / 2; x < w / 2; x += 11) g.fillRect(x, -10 - row * 11, 10, 10).strokeRect(x, -10 - row * 11, 10, 10);
    }
    for (const x of [-22, -8, 6, 20]) g.fillRect(x - 3, -88, 7, 55).strokeRect(x - 3, -88, 7, 55);
    g.fillTriangle(-34, -88, 34, -88, 0, -112).strokeTriangle(-34, -88, 34, -88, 0, -112);
    return 114;
  },
  leaf_banners(g) {
    for (const [x, h] of [[-30, 100], [0, 125], [30, 100]] as const) {
      g.fillStyle(0x7a5232).fillRect(x - 2, -h, 4, h);
      g.fillStyle(x === 0 ? 0x4f9a3a : 0x6dbb4a).fillEllipse(x + 14, -h + 16, 28, 14);
      g.fillStyle(0x3b7a2a).fillTriangle(x + 2, -h + 30, x + 26, -h + 34, x + 2, -h + 44);
    }
    return 128;
  },
  crumb_pyramid(g) {
    g.fillStyle(0xc89a5b).fillTriangle(-60, 0, 60, 0, 0, -96);
    g.fillStyle(0x9c6f37);
    for (let y = -8; y > -92; y -= 9) {
      const half = 60 * (1 + y / 96);
      for (let x = -half + 6; x < half - 4; x += 12) g.fillCircle(x + ((y / 9) % 2 ? 6 : 0), y, 2.4);
    }
    g.fillStyle(0xffe08a).fillCircle(0, -96, 4);
    return 100;
  },
  tunnel_cathedral(g) {
    g.fillStyle(0x5a3a22).fillRect(-46, -70, 92, 70);
    for (const [x, h] of [[-46, 110], [0, 140], [46, 110]] as const) {
      g.fillStyle(0x5a3a22).fillRect(x - 10, -h + 20, 20, h - 20);
      g.fillTriangle(x - 12, -h + 20, x + 12, -h + 20, x, -h);
    }
    g.fillStyle(0x2a180c);
    g.fillRect(-12, -34, 24, 34).fillTriangle(-12, -34, 12, -34, 0, -50);
    for (const x of [-30, 30]) g.fillRect(x - 5, -54, 10, 22).fillTriangle(x - 5, -54, x + 5, -54, x, -62);
    g.fillStyle(0xffd27a, 0.8).fillCircle(0, -100, 6);
    return 140;
  },
  cursor_idol(g) {
    g.fillStyle(0x6d6a63).fillRect(-24, -16, 48, 16);
    const s = 1.6; // classic arrow pointer, scaled up
    const pts = [[0, 0], [0, 50], [12, 39], [20, 58], [28, 54], [20, 36], [36, 36]].map(([x, y]) => new Phaser.Math.Vector2(x * s - 14, y * s - 112));
    g.fillStyle(0xe8b93c).fillPoints(pts, true);
    g.lineStyle(3, 0x7a5a12).strokePoints(pts, true);
    return 115;
  },
};

/**
 * A monument at surface x. `progress` 0..1 reveals it from the ground up (the ants are building it);
 * update it later with `setMonumentProgress`.
 */
export function drawMonument(scene: Phaser.Scene, unlock: Unlock, x: number, progress: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const h = DRAW[unlock](g) + 6;
  const c = scene.add.container(x, BASE_Y, [g]).setDepth(2).setData('h', h);
  const mask = scene.make.graphics({}, false);
  c.setData('mask', mask);
  c.setMask(mask.createGeometryMask());
  setMonumentProgress(c, progress);
  return c;
}

export function setMonumentProgress(c: Phaser.GameObjects.Container, progress: number): void {
  const mask = c.getData('mask') as G | null;
  if (!mask) return; // already finished
  const h = c.getData('h') as number;
  const shown = h * Phaser.Math.Clamp(progress, 0, 1);
  mask.clear().fillStyle(0xffffff).fillRect(c.x - 90, BASE_Y + 4 - shown, 180, shown + 4);
  if (progress >= 1) { c.clearMask(true); mask.destroy(); c.setData('mask', null); }
}
