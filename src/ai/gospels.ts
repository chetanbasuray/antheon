import type { GenerativeModel } from 'firebase/ai';
import type { Gospel, LogEntry } from '../types';
import { gospelPrompt } from './prompts';

const MAX_PENDING = 60;
const MAX_WORDS = 80;
const RETRY_MS = 15000;
const TIMEOUT_MS = 45000; // slowest seen live: ~22 s

interface Opts {
  run: (lines: LogEntry[]) => Promise<Gospel>;
  onGospel: (g: Gospel) => void;
  /** a request failed or timed out; n lines wait for the retry */
  onFail?: (n: number) => void;
  isOnline: () => boolean;
  now: () => number;
  rng?: () => number;
}

/**
 * Every 8 to 12 priest lines go up to the heavens and come back as a gospel.
 * Offline or after a failed request, lines keep piling up and all go up together once it works.
 */
export class GospelScheduler {
  private pending: LogEntry[] = [];
  private running = false;
  private retryAt = 0;
  private gap: number;

  constructor(private readonly o: Opts) { this.gap = this.nextGap(); }

  record(e: LogEntry): void {
    this.pending.push(e);
    if (this.pending.length > MAX_PENDING) this.pending.shift();
  }

  isRunning(): boolean { return this.running; }

  async tick(): Promise<void> {
    if (this.running || this.pending.length < this.gap || !this.o.isOnline() || this.o.now() < this.retryAt) return;
    this.running = true;
    const batch = this.pending.slice();
    try {
      let timer = 0;
      const timeout = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('gospel: timeout')), TIMEOUT_MS) as unknown as number; });
      const g = await Promise.race([this.o.run(batch), timeout]).finally(() => clearTimeout(timer));
      this.pending = this.pending.slice(batch.length);
      this.gap = this.nextGap();
      this.o.onGospel(g);
    } catch {
      this.retryAt = this.o.now() + RETRY_MS;
      this.o.onFail?.(batch.length);
    } finally {
      this.running = false;
    }
  }

  private nextGap(): number { return 8 + Math.floor((this.o.rng ?? Math.random)() * 5); }
}

/** Throws on any invalid result so the scheduler keeps the batch and retries. */
export function makeGospelRun(model: GenerativeModel, getAgeName: () => string): (lines: LogEntry[]) => Promise<Gospel> {
  return async lines => {
    const { response } = await model.generateContent(gospelPrompt(getAgeName(), lines));
    const r = JSON.parse(response.text()) as Record<string, unknown>;
    const str = (k: string) => {
      const v = r[k];
      if (typeof v !== 'string' || !v.trim()) throw new Error(`gospel: bad ${k}`);
      return v.trim();
    };
    return { title: str('title'), gospel: str('gospel').split(/\s+/).slice(0, MAX_WORDS).join(' '), commandment: str('commandment'), lines: lines.length };
  };
}

export function gospelLogEntry(g: Gospel, at: number): LogEntry {
  return { at, source: 'cloud', speech: `A new gospel descends: “${g.title}”. ${g.commandment}`, events: `cloud gospel from ${g.lines} priest lines` };
}
