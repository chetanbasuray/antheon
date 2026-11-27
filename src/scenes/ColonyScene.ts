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
    this.input.on('gameout', () => { this.pointerIn = false; });
    this.input.on('pointermove', () => { this.pointerIn = true; });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.squish(p.worldX, p.worldY));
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
    if (cursor) this.sense(cursor, time);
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

  private emitEvent(kind: EventKind, text?: string): void {
    const e: GameEvent = text === undefined ? { kind, at: Date.now() } : { kind, at: Date.now(), text };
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
