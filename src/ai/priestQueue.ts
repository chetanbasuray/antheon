import type { EventKind, GameEvent, PriestReply, Source } from '../types';
import { cannedReply } from './priestReply';

export type PriestCall = (events: GameEvent[]) => Promise<{ reply: PriestReply; source: Source }>;

const CLOUD_GAP_MS = 6000;
const QUOTA_BACKOFF_MS = 60000;
const MAX_BATCH = 20;

/** One priest request in flight; everything that happens meanwhile is batched into the next one. */
export class PriestQueue {
  private pending: GameEvent[] = [];
  private inFlight = false;
  private eraBusy = false;
  private cloudReadyAt = 0;
  private fallbackUntil = 0;

  constructor(
    private readonly call: PriestCall,
    private readonly onReply: (r: PriestReply, s: Source, events: GameEvent[]) => void,
    private readonly now: () => number,
  ) {}

  push(e: GameEvent): void {
    this.pending.push(e);
    if (this.pending.length > MAX_BATCH) this.pending.shift();
    this.tick();
  }

  setEraBusy(b: boolean): void { this.eraBusy = b; }

  /** Call often (every frame); starts the next request when allowed. */
  tick(): void {
    if (this.inFlight || this.eraBusy || this.pending.length === 0) return;
    const now = this.now();
    if (now < this.cloudReadyAt) return;

    const events = this.pending;
    this.pending = [];
    if (now < this.fallbackUntil) {
      this.onReply(cannedReply(events.map(e => e.kind)), 'fallback', events);
      return;
    }

    this.inFlight = true;
    this.call(events).then(
      ({ reply, source }) => {
        // quota guard: only an on-device reply is free; cloud, blocked or invalid replies all spend a call
        if (source !== 'local') this.cloudReadyAt = this.now() + CLOUD_GAP_MS;
        this.onReply(reply, source, events);
      },
      err => {
        this.cloudReadyAt = this.now() + CLOUD_GAP_MS;
        if (isQuotaError(err)) this.fallbackUntil = this.now() + QUOTA_BACKOFF_MS;
        this.onReply(cannedReply(events.map(e => e.kind)), 'fallback', events);
      },
    ).finally(() => { this.inFlight = false; });
  }
}

function isQuotaError(err: unknown): boolean {
  const e = err as { status?: unknown; message?: unknown } | null;
  return e?.status === 429 || (typeof e?.message === 'string' && e.message.includes('429'));
}

const NOUN: Record<EventKind, [string, string]> = {
  cursor_near: ['approach', 'approaches'],
  cursor_shake: ['shake', 'shakes'],
  cursor_rest: ['rest', 'rests'],
  squish: ['squish', 'squishes'],
  tablet: ['tablet', 'tablets'],
  sigil: ['sigil drawn in the sky', 'sigils drawn in the sky'],
};

/** "2 shakes, 1 squish" — counts in order of first appearance. */
export function summarizeEvents(events: GameEvent[]): string {
  const counts = new Map<EventKind, number>();
  for (const e of events) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
  return [...counts].map(([k, n]) => `${n} ${NOUN[k][n === 1 ? 0 : 1]}`).join(', ');
}
