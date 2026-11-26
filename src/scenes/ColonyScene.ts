import Phaser from 'phaser';

export const W = 1280;
export const H = 720;
export const SKY_H = Math.round(H * 0.3);
export const SURFACE_Y = SKY_H + 40;

export class ColonyScene extends Phaser.Scene {
  constructor() { super('colony'); }

  create() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x7fb7e6, 0x7fb7e6, 0xf3d9a4, 0xf3d9a4, 1);
    g.fillRect(0, 0, W, SKY_H);
    g.fillStyle(0x6b8f3a).fillRect(0, SKY_H, W, SURFACE_Y - SKY_H);
    g.fillStyle(0x7a5232).fillRect(0, SURFACE_Y, W, H - SURFACE_Y);
  }
}
