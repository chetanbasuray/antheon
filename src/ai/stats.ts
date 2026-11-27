import type { Source } from '../types';

type Avg = { n: number; ms: number };
const avg = (a: Avg) => (a.n ? Math.round(a.ms / a.n) : null);

/** Live hybrid meter: which model answered, how fast, and how much stayed on the device. */
export class HybridStats {
  private counts: Record<Source, number> = { local: 0, cloud: 0, fallback: 0, unknown: 0 };
  private lat: Record<'local' | 'cloud' | 'era' | 'gospel', Avg> = { local: { n: 0, ms: 0 }, cloud: { n: 0, ms: 0 }, era: { n: 0, ms: 0 }, gospel: { n: 0, ms: 0 } };

  reply(source: Source): void { this.counts[source]++; }

  latency(source: Source, ms: number): void {
    if (source === 'local' || source === 'cloud') { this.lat[source].n++; this.lat[source].ms += ms; }
  }

  era(ms: number): void { this.lat.era.n++; this.lat.era.ms += ms; }

  gospel(ms: number): void { this.lat.gospel.n++; this.lat.gospel.ms += ms; }

  view() {
    const c = this.counts;
    const total = c.local + c.cloud + c.fallback + c.unknown;
    return {
      local: c.local, cloud: c.cloud, fallback: c.fallback,
      localShare: total ? c.local / total : 0,
      localMs: avg(this.lat.local), cloudMs: avg(this.lat.cloud),
      eras: this.lat.era.n, eraMs: avg(this.lat.era),
      gospels: this.lat.gospel.n, gospelMs: avg(this.lat.gospel),
    };
  }
}
export type StatsView = ReturnType<HybridStats['view']>;
