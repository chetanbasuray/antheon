import type { EventKind, PriestAction, PriestTarget } from '../types';
import { H, SKY_H, W } from '../world';

export type AntState = 'wander' | 'forage' | 'flee' | 'worship' | 'build' | 'mourn' | 'heresy' | 'celebrate';
export interface Pt { x: number; y: number }
export interface Ant {
  id: number; x: number; y: number; vx: number; vy: number; state: AntState; alive: boolean;
  /** colony clock (ms) when the ant goes back to wander */
  until?: number;
  /** what a reflex pointed this ant at (flee from / mourn around / look at) */
  focus?: Pt;
}
export interface StepCtx { cursor?: Pt; tablet?: Pt; nest: Pt; site?: Pt }

const MAX_ANTS = 50;
const HATCH_MS = 10_000;
const REFLEX_MS = 3000;
const TOP = SKY_H + 6;
const BOTTOM = H - 6;
const SPEED: Record<AntState, number> = {
  wander: 30, forage: 40, flee: 140, worship: 60, build: 50, mourn: 40, heresy: 70, celebrate: 30,
};
const ACTION_STATE: Partial<Record<PriestAction, AntState>> = {
  flee: 'flee', worship: 'worship', mass_prayer: 'worship', build_shrine: 'build',
  declare_heresy: 'heresy', celebrate: 'celebrate', mourn: 'mourn',
};
const REFLEX: Record<EventKind, [AntState, number]> = {
  cursor_shake: ['flee', 200],
  squish: ['mourn', 120],
  cursor_near: ['worship', 150],
  cursor_rest: ['worship', 220],
  tablet: ['worship', 250],
  sigil: ['worship', 300],
};

/** mulberry32 */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic ant farm. Reflexes act instantly on nearby ants; priest actions steer the whole colony for a while. */
export class Colony {
  ants: Ant[] = [];
  mood = 0;
  private t = 0;
  private hatchAcc = 0;
  private target?: PriestTarget;
  private readonly rand: () => number;

  constructor(seed: number) {
    this.rand = rng(seed);
    for (let i = 0; i < MAX_ANTS; i++) {
      this.ants.push(this.newAnt(i, 40 + this.rand() * (W - 80), TOP + this.rand() * (BOTTOM - TOP)));
    }
  }

  addMood(d: number): void { this.mood = Math.max(-10, Math.min(10, this.mood + d)); }

  reflex(kind: EventKind, at?: Pt): void {
    if (!at) return;
    const [state, radius] = REFLEX[kind];
    for (const a of this.ants) {
      if (a.alive && Math.hypot(a.x - at.x, a.y - at.y) <= radius) this.set(a, state, REFLEX_MS, at);
    }
  }

  applyAction(action: PriestAction, target?: PriestTarget, durationMs = 6000): void {
    const state = ACTION_STATE[action];
    if (!state) return;
    this.target = target;
    for (const a of this.ants) if (a.alive) this.set(a, state, durationMs);
  }

  squishAt(x: number, y: number, radius = 24): Ant | null {
    let best: Ant | null = null;
    let bestD = radius;
    for (const a of this.ants) {
      const d = Math.hypot(a.x - x, a.y - y);
      if (a.alive && d <= bestD) { best = a; bestD = d; }
    }
    if (best) best.alive = false;
    return best;
  }

  step(dtMs: number, ctx: StepCtx): void {
    this.t += dtMs;
    this.hatch(dtMs, ctx.nest);
    const dt = Math.min(dtMs, 100) / 1000; // big frame gaps don't teleport ants
    for (const a of this.ants) {
      if (!a.alive) continue;
      if (a.state !== 'wander' && a.until !== undefined && this.t >= a.until) {
        a.state = 'wander'; a.until = undefined; a.focus = undefined;
      }
      this.steer(a, dt, ctx);
      a.x = Math.max(0, Math.min(W, a.x + a.vx * dt));
      a.y = Math.max(TOP, Math.min(BOTTOM, a.y + a.vy * dt));
      if (a.x <= 0 || a.x >= W) a.vx = -a.vx;
      if (a.y <= TOP || a.y >= BOTTOM) a.vy = -a.vy;
    }
  }

  private set(a: Ant, state: AntState, ms: number, focus?: Pt): void {
    a.state = state; a.until = this.t + ms; a.focus = focus;
  }

  private hatch(dtMs: number, nest: Pt): void {
    let alive = this.ants.filter(a => a.alive).length;
    if (alive >= MAX_ANTS) { this.hatchAcc = 0; return; }
    this.hatchAcc += dtMs;
    while (this.hatchAcc >= HATCH_MS && alive < MAX_ANTS) {
      this.hatchAcc -= HATCH_MS;
      const slot = this.ants.findIndex(a => !a.alive);
      const ant = this.newAnt(slot >= 0 ? this.ants[slot].id : this.ants.length, nest.x, nest.y);
      if (slot >= 0) this.ants[slot] = ant; else this.ants.push(ant);
      alive++;
    }
  }

  private goal(a: Ant, ctx: StepCtx): Pt | undefined {
    const pick = (fallback?: Pt) =>
      a.focus ?? (this.target === 'cursor' ? ctx.cursor : this.target === 'tablet' ? ctx.tablet
        : this.target === 'nest' ? ctx.nest : undefined) ?? fallback;
    switch (a.state) {
      case 'worship': return pick(ctx.cursor ?? ctx.nest);
      case 'build': return ctx.site ?? pick(ctx.nest);
      case 'heresy': return pick(ctx.tablet ?? ctx.cursor);
      case 'flee': case 'mourn': return pick(ctx.cursor);
      default: return undefined;
    }
  }

  private steer(a: Ant, dt: number, ctx: StepCtx): void {
    const speed = SPEED[a.state];
    const g = this.goal(a, ctx);
    const gx = g?.x ?? a.x;
    const gy = g ? Math.max(TOP, g.y) : a.y; // the god lives in the sky; ants gather on the ground below it
    const dx = gx - a.x, dy = gy - a.y, d = Math.hypot(dx, dy) || 1;
    let tx: number, ty: number;
    switch (a.state) {
      case 'flee': tx = -dx / d; ty = -dy / d; break;
      case 'mourn': tx = -dy / d + (d > 30 ? dx / d : -dx / d) * 0.5; ty = dx / d; break; // circle at ~30 px
      case 'worship': case 'build': case 'heresy':
        if (d < (a.state === 'heresy' ? 12 : 40)) { tx = (this.rand() - 0.5) * 0.4; ty = (this.rand() - 0.5) * 0.4; }
        else { tx = dx / d; ty = dy / d; }
        break;
      case 'celebrate': tx = (this.rand() - 0.5) * 2; ty = (this.rand() - 0.5) * 2; break;
      default: { // wander / forage: drift with jitter
        const h = Math.atan2(a.vy, a.vx) + (this.rand() - 0.5) * 6 * dt;
        tx = Math.cos(h); ty = Math.sin(h);
      }
    }
    const k = Math.min(1, dt * 6); // ease velocity toward the wanted direction
    a.vx += (tx * speed - a.vx) * k;
    a.vy += (ty * speed - a.vy) * k;
  }

  private newAnt(id: number, x: number, y: number): Ant {
    const h = this.rand() * Math.PI * 2;
    return { id, x, y, vx: Math.cos(h) * SPEED.wander, vy: Math.sin(h) * SPEED.wander, state: 'wander', alive: true };
  }
}
