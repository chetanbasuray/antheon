import Phaser from 'phaser';
import { Colony, type Ant, type Pt } from '../sim/colony';
import { GestureDetector } from '../sim/gestures';
import type { EraResult, EventKind, GameEvent, Source } from '../types';
import { BADGE } from '../ui/hud';
import { H, monumentSlotX, SKY_H, SURFACE_Y, W } from '../world';
import { drawMonument, setMonumentProgress } from './monuments';

export { H, SKY_H, SURFACE_Y, W };

const NEAR_PX = 150;
const NEAR_EVERY_MS = 2000;
const TABLET_STAYS_MS = 20_000;
const ANT_COLOR = 0x23150c;
const ANT_SCALE = 1.5;
const BUILD_MS = 30_000;
const MIN_SIGIL_PX = 80;

/** Draws the colony and turns pointer input into reflexes + `game-event` emissions. */
export class ColonyScene extends Phaser.Scene {
  colony!: Colony;
  readonly nest: Pt = { x: W / 2, y: H - 70 };
  /** where ants carry grains during build (set by the monument code) */
  site?: Pt;
  private tablet?: Pt;
  private gestures = new GestureDetector();
  private pointerIn = false;
  private lastNear = -Infinity;
  private antsG!: Phaser.GameObjects.Graphics;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private bubble?: Phaser.GameObjects.Container;
  private night!: Phaser.GameObjects.Container;
  private stroke?: { pts: Pt[]; g: Phaser.GameObjects.Graphics };

  constructor() { super('colony'); }

  create() {
    this.colony = new Colony(Date.now() & 0xffff);
    this.drawWorld();
    this.antsG = this.add.graphics().setDepth(5);
    // offline: the sky darkens and stars come out (the heavens are silent)
    const dusk = this.add.graphics().fillStyle(0x141c33, 0.72).fillRect(0, 0, W, SKY_H);
    const stars = this.add.graphics().fillStyle(0xfff6d5, 0.9);
    for (let i = 0; i < 40; i++) stars.fillCircle(Phaser.Math.Between(4, W - 4), Phaser.Math.Between(4, SKY_H - 30), Math.random() < 0.2 ? 1.6 : 1);
    this.night = this.add.container(0, 0, [dusk, stars]).setDepth(1).setAlpha(0);

    const dot = this.make.graphics({}, false);
    dot.fillStyle(0xffffff).fillCircle(3, 3, 3).generateTexture('spark', 6, 6).destroy();
    this.sparks = this.add.particles(0, 0, 'spark', {
      emitting: false, lifespan: 900, speed: { min: 10, max: 40 }, angle: { min: 240, max: 300 },
      scale: { start: 0.8, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xffe08a, 0xfff6d5, 0xffb84d],
    }).setDepth(6);

    this.input.on('gameover', () => { this.pointerIn = true; });
    this.input.on('gameout', () => { this.pointerIn = false; this.endSigil(); });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { this.pointerIn = true; if (p.isDown) this.extendSigil(p.worldX, p.worldY); });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.worldY < SKY_H) this.stroke = { pts: [{ x: p.worldX, y: p.worldY }], g: this.add.graphics().setDepth(7) };
      else this.squish(p.worldX, p.worldY);
    });
    this.input.on('pointerup', () => this.endSigil());
    this.input.on('pointerupoutside', () => this.endSigil()); // released off the canvas
    let monuments = 0;
    this.events.on('era', (era: EraResult, restored: boolean) => this.raiseMonument(era, monumentSlotX(monuments++), restored));
  }

  /** Saved eras stand at once; a new era's monument is built by the ants over 30 s. */
  private raiseMonument(era: EraResult, x: number, restored: boolean): void {
    const m = drawMonument(this, era.unlock, x, restored ? 1 : 0);
    if (restored) return;
    this.site = { x, y: SURFACE_Y - 6 };
    this.colony.applyAction('build_shrine', undefined, BUILD_MS);
    this.tweens.addCounter({
      from: 0, to: 1, duration: BUILD_MS,
      onUpdate: tw => setMonumentProgress(m, tw.getValue() ?? 0),
      onComplete: () => {
        setMonumentProgress(m, 1);
        this.site = undefined;
        this.colony.applyAction('celebrate', undefined, 4000);
        this.sparks.emitParticleAt(x, SURFACE_Y - 70, 30);
      },
    });
  }

  update(time: number, delta: number) {
    const cursor = this.cursor();
    if (cursor && !this.stroke) this.sense(cursor, time); // drawing a sigil is not a shake
    this.colony.step(delta, { cursor, tablet: this.tablet, nest: this.nest, site: this.site });
    this.drawAnts(time);
    const p = this.priest();
    if (this.bubble && p) this.bubble.setPosition(Phaser.Math.Clamp(p.x, 130, W - 130), Math.max(SKY_H - 20, p.y - 18));
  }

  setOffline(offline: boolean): void {
    this.tweens.add({ targets: this.night, alpha: offline ? 1 : 0, duration: 1500 });
  }

  /** Speech bubble over the priest ant, tagged with which model answered. */
  say(text: string, source: Source): void {
    this.bubble?.destroy();
    const label = this.add.text(0, 0, text, {
      fontFamily: 'Georgia, serif', fontSize: '14px', color: '#2b2017', wordWrap: { width: 230 },
    }).setOrigin(0.5, 1);
    const tag = this.add.text(0, -label.height - 4, BADGE[source], { fontFamily: 'system-ui, sans-serif', fontSize: '11px', color: '#6b5844' }).setOrigin(0.5, 1);
    const w = Math.max(label.width, tag.width) + 20, h = label.height + tag.height + 16;
    const bg = this.add.graphics();
    bg.fillStyle(0xfff8e8, 0.95).fillRoundedRect(-w / 2, -h - 2, w, h, 8).fillTriangle(-6, -3, 6, -3, 0, 6);
    bg.lineStyle(1, 0xc9b48f).strokeRoundedRect(-w / 2, -h - 2, w, h, 8);
    label.setY(-8);
    tag.setY(-label.height - 10);
    const bubble = this.add.container(0, 0, [bg, label, tag]).setDepth(8);
    this.bubble = bubble;
    this.tweens.add({ targets: bubble, alpha: 0, delay: 5000, duration: 600, onComplete: () => { bubble.destroy(); if (this.bubble === bubble) this.bubble = undefined; } });
  }

  /** Drop a stone tablet from the sky; emits a `tablet` event when it lands. */
  dropTablet(text: string, x = Phaser.Math.Between(120, W - 120)): void {
    const label = this.add.text(0, 0, text, {
      fontFamily: 'Georgia, serif', fontSize: '15px', color: '#3a2e22', align: 'center', wordWrap: { width: 150 },
    }).setOrigin(0.5);
    const w = Math.max(70, label.width + 22), h = label.height + 16;
    const stone = this.add.graphics();
    stone.fillStyle(0x6d6559).fillRoundedRect(-w / 2 + 3, -h / 2 + 4, w, h, 8);
    stone.fillStyle(0xc9bfae).fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    stone.lineStyle(2, 0x8a8070).strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
    const box = this.add.container(x, -h, [stone, label]).setDepth(4).setAngle(Phaser.Math.Between(-12, 12));
    const restY = SURFACE_Y - h / 2 + 4;
    this.tweens.add({
      targets: box, y: restY, angle: Phaser.Math.Between(-4, 4), duration: 1400, ease: 'Bounce.easeOut',
      onComplete: () => {
        const at = { x, y: SURFACE_Y };
        this.tablet = at;
        this.cameras.main.shake(120, 0.003);
        this.sparks.emitParticleAt(x, SURFACE_Y - 4, 14);
        this.colony.reflex('tablet', at);
        this.emitEvent('tablet', text);
        this.tweens.add({
          targets: box, alpha: 0, delay: TABLET_STAYS_MS, duration: 1500,
          onComplete: () => { box.destroy(); if (this.tablet === at) this.tablet = undefined; },
        });
      },
    });
  }

  /** The priest is the oldest living ant. */
  priest(): Ant | undefined { return this.colony.ants.find(a => a.alive); }

  private cursor(): Pt | undefined {
    const p = this.input.activePointer;
    return this.pointerIn ? { x: p.worldX, y: p.worldY } : undefined;
  }

  private sense(cursor: Pt, time: number): void {
    for (const kind of this.gestures.push(cursor.x, cursor.y, time)) {
      this.colony.reflex(kind, cursor);
      this.emitEvent(kind);
    }
    if (time - this.lastNear >= NEAR_EVERY_MS &&
        this.colony.ants.some(a => a.alive && Math.hypot(a.x - cursor.x, a.y - cursor.y) <= NEAR_PX)) {
      this.lastNear = time;
      this.colony.reflex('cursor_near', cursor);
      this.emitEvent('cursor_near');
    }
  }

  private extendSigil(x: number, y: number): void {
    const s = this.stroke;
    if (!s) return;
    const last = s.pts[s.pts.length - 1];
    if (Math.hypot(x - last.x, y - last.y) < 4) return;
    s.pts.push({ x, y: Math.min(y, SKY_H) });
    const g = s.g.clear();
    for (const [w, a] of [[12, 0.25], [4, 1]] as const) {
      g.lineStyle(w, 0xfff6c8, a).beginPath().moveTo(s.pts[0].x, s.pts[0].y);
      for (const p of s.pts) g.lineTo(p.x, p.y);
      g.strokePath();
    }
  }

  /** A long enough stroke becomes a sigil: the ants worship it and the priest is shown a picture of it. */
  private endSigil(): void {
    const s = this.stroke;
    if (!s) return;
    this.stroke = undefined;
    this.tweens.add({ targets: s.g, alpha: 0, delay: 1500, duration: 2500, onComplete: () => s.g.destroy() });
    let len = 0;
    for (let i = 1; i < s.pts.length; i++) len += Math.hypot(s.pts[i].x - s.pts[i - 1].x, s.pts[i].y - s.pts[i - 1].y);
    if (len < MIN_SIGIL_PX) return;
    const cx = s.pts.reduce((t, p) => t + p.x, 0) / s.pts.length;
    for (const p of s.pts.filter((_, i) => i % 6 === 0)) this.sparks.emitParticleAt(p.x, p.y, 2);
    this.colony.reflex('sigil', { x: cx, y: SKY_H });
    this.emitEvent('sigil', undefined, sigilPng(s.pts));
  }

  private squish(x: number, y: number): void {
    const ant = this.colony.squishAt(x, y, 20);
    if (!ant) return;
    const splat = this.add.graphics({ x: ant.x, y: ant.y }).setDepth(3);
    splat.fillStyle(0x5a1f12, 0.85).fillCircle(0, 0, 5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.random();
      splat.fillCircle(Math.cos(a) * 7, Math.sin(a) * 6, 1.5 + Math.random() * 1.5);
    }
    this.tweens.add({ targets: splat, alpha: 0, delay: 6000, duration: 3000, onComplete: () => splat.destroy() });
    this.colony.reflex('squish', { x: ant.x, y: ant.y });
    this.emitEvent('squish');
  }

  private emitEvent(kind: EventKind, text?: string, image?: string): void {
    const e: GameEvent = { kind, at: Date.now(), ...(text !== undefined && { text }), ...(image && { image }) };
    this.events.emit('game-event', e);
  }

  private drawWorld(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x7fb7e6, 0x7fb7e6, 0xf3d9a4, 0xf3d9a4, 1).fillRect(0, 0, W, SKY_H);
    g.fillStyle(0x6b8f3a).fillRect(0, SKY_H, W, SURFACE_Y - SKY_H);
    g.fillStyle(0x7a5232).fillRect(0, SURFACE_Y, W, H - SURFACE_Y);
    // grass tufts
    g.lineStyle(2, 0x557530);
    for (let x = 6; x < W; x += 11) g.lineBetween(x, SKY_H + 2, x + Phaser.Math.Between(-3, 3), SKY_H - Phaser.Math.Between(3, 9));
    // soil speckles, tunnels, nest chamber
    g.fillStyle(0x684427);
    for (let i = 0; i < 260; i++) g.fillCircle(Phaser.Math.Between(0, W), Phaser.Math.Between(SURFACE_Y + 4, H), Phaser.Math.Between(1, 3));
    g.fillStyle(0x4a2f1b);
    const tunnels: [number, number, number, number][] = [[W / 2, SURFACE_Y, W / 2 - 160, H - 150], [W / 2, SURFACE_Y, W / 2 + 210, H - 120], [W / 2 - 160, H - 150, W / 2 - 360, H - 60]];
    for (const [x1, y1, x2, y2] of tunnels) {
      for (let s = 0; s <= 1; s += 0.02) g.fillCircle(x1 + (x2 - x1) * s, y1 + (y2 - y1) * s + Math.sin(s * 9) * 14, 11);
    }
    g.fillEllipse(this.nest.x, this.nest.y, 170, 70);
    g.fillEllipse(W / 2 - 360, H - 60, 90, 40);
    g.fillEllipse(W / 2 + 210, H - 120, 100, 44);
  }

  private drawAnts(time: number): void {
    const g = this.antsG.clear();
    const priest = this.priest();
    for (const a of this.colony.ants) {
      if (!a.alive) continue;
      const head = Math.atan2(a.vy, a.vx);
      const cos = Math.cos(head), sin = Math.sin(head);
      const s = (a === priest ? 1.35 : 1) * ANT_SCALE;
      const at = (f: number, side = 0) => [a.x + (cos * f - sin * side) * s, a.y + (sin * f + cos * side) * s] as const;
      const moving = Math.hypot(a.vx, a.vy) > 8;
      const phase = moving ? Math.sin(time / 60 + a.id) * 1.6 : 0;
      g.lineStyle(1.4, ANT_COLOR);
      for (const f of [-1.5, 0, 1.5]) {
        const [bx, by] = at(f);
        const sw = f === 0 ? -phase : phase;
        for (const side of [-1, 1]) {
          const [lx, ly] = at(f + sw * side, side * 4.5);
          g.lineBetween(bx, by, lx, ly);
        }
      }
      g.fillStyle(ANT_COLOR);
      const [ax, ay] = at(-4); g.fillEllipse(ax, ay, 5.5 * s, 4.5 * s);
      const [tx, ty] = at(0); g.fillCircle(tx, ty, 1.8 * s);
      const [hx, hy] = at(3.4); g.fillCircle(hx, hy, 2.2 * s);
      if (a === priest) { // tiny pointed hat
        g.fillStyle(0xe2b13c).fillTriangle(hx - 4, hy - 3, hx + 4, hy - 3, hx, hy - 12);
      }
      if ((a.state === 'celebrate' || a.state === 'worship') && Math.random() < 0.012) this.sparks.emitParticleAt(a.x, a.y - 4, 1);
    }
  }
}

/** The stroke, fitted into a 256 px square, as base64 PNG (what the priest model sees). */
function sigilPng(pts: Pt[]): string {
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const k = 200 / Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1d2a4a';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#fff6c8';
  g.lineWidth = 10;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](28 + (p.x - minX) * k, 28 + (p.y - minY) * k));
  g.stroke();
  return c.toDataURL('image/png').slice('data:image/png;base64,'.length);
}
