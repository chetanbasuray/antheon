import { UNLOCKS, type EraResult, type LogEntry, type Unlock } from '../types';

const MAX_LOG = 60;
const RETRY_MS = 15000;

interface Opts {
  eraMs: number;
  run: (log: LogEntry[]) => Promise<EraResult>;
  onEra: (r: EraResult) => void;
  isOnline: () => boolean;
  now: () => number;
}

/** Ends an era every eraMs. A due era waits (offline or failed) and never doubles up after a long gap. */
export class EraScheduler {
  private log: LogEntry[] = [];
  private lastEraEnd: number;
  private forced = false;
  private running = false;
  private retryAt = 0;

  constructor(private readonly o: Opts) { this.lastEraEnd = o.now(); }

  record(e: LogEntry): void {
    this.log.push(e);
    if (this.log.length > MAX_LOG) this.log.shift();
  }

  endNow(): void { this.forced = true; }

  pendingCount(): number { return this.isDue() ? 1 : 0; }

  isRunning(): boolean { return this.running; }

  msUntilNext(): number { return Math.max(0, this.lastEraEnd + this.o.eraMs - this.o.now()); }

  async tick(): Promise<void> {
    if (this.running || !this.isDue() || !this.o.isOnline() || this.o.now() < this.retryAt) return;
    this.running = true;
    const taken = this.log.length;
    try {
      const r = await this.o.run(this.log.slice());
      this.log = this.log.slice(taken);
      this.lastEraEnd = this.o.now();
      this.forced = false;
      this.o.onEra(r);
    } catch {
      this.retryAt = this.o.now() + RETRY_MS;
    } finally {
      this.running = false;
    }
  }

  private isDue(): boolean { return this.forced || this.o.now() - this.lastEraEnd >= this.o.eraMs; }
}

/** The suggested monument if new, else the first unused one, else repeat the suggestion. */
export function pickUnlock(used: Unlock[], suggested: Unlock): Unlock {
  if (!used.includes(suggested)) return suggested;
  return UNLOCKS.find(u => !used.includes(u)) ?? suggested;
}

/** A finished era as a line in the priest log, so the cloud's work shows next to the on-device lines. */
export function eraLogEntry(era: EraResult, at: number): LogEntry {
  const parts = ['cloud chronicle', `new age: ${era.ageName}`, `monument: ${era.unlock.replace(/_/g, ' ')}`];
  if (era.verdict) parts.push(`last prophecy ${era.verdict}`);
  return { at, source: 'cloud', speech: `The scribes wrote “${era.title}”.`, events: parts.join(' · ') };
}
