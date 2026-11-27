import type { EventKind } from '../types';

interface Opts { shakeReversals?: number; shakeWindowMs?: number; restMs?: number; restRadiusPx?: number }

/** Turns raw pointer samples into 'cursor_shake' and 'cursor_rest' events. */
export class GestureDetector {
  private readonly shakeReversals: number;
  private readonly shakeWindowMs: number;
  private readonly restMs: number;
  private readonly restRadiusPx: number;
  private lastX: number | null = null;
  private dir = 0;
  private reversals: number[] = [];
  private anchor: { x: number; y: number; at: number } | null = null;
  private restFired = false;

  constructor(opts: Opts = {}) {
    this.shakeReversals = opts.shakeReversals ?? 4;
    this.shakeWindowMs = opts.shakeWindowMs ?? 1000;
    this.restMs = opts.restMs ?? 3000;
    this.restRadiusPx = opts.restRadiusPx ?? 8;
  }

  push(x: number, y: number, at: number): EventKind[] {
    const out: EventKind[] = [];

    if (this.lastX !== null) {
      const dx = x - this.lastX;
      if (Math.abs(dx) > 2) {
        const d = Math.sign(dx);
        if (this.dir !== 0 && d !== this.dir) this.reversals.push(at);
        this.dir = d;
      }
    }
    this.lastX = x;
    this.reversals = this.reversals.filter(t => at - t <= this.shakeWindowMs);
    if (this.reversals.length >= this.shakeReversals) {
      out.push('cursor_shake');
      this.reversals = [];
    }

    if (!this.anchor || Math.hypot(x - this.anchor.x, y - this.anchor.y) > this.restRadiusPx) {
      this.anchor = { x, y, at };
      this.restFired = false;
    } else if (!this.restFired && at - this.anchor.at >= this.restMs) {
      out.push('cursor_rest');
      this.restFired = true;
    }
    return out;
  }
}
