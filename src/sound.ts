const KEY = 'antheon-muted';
export type Cue = 'chime' | 'rumble' | 'squish' | 'choir' | 'murmur';

const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

/** All sound is synthesised with Web Audio: no files. Silent if Web Audio is missing. */
export class Sound {
  muted = read();
  private ctx?: AudioContext;
  private master?: GainNode;

  /** Call inside a user gesture (the start click) so the browser allows audio. */
  start(): void {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(this.ctx.destination);
    this.drone();
  }

  toggle(): void {
    this.muted = !this.muted;
    try { localStorage.setItem(KEY, this.muted ? '1' : '0'); } catch { /* private mode */ }
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  play(cue: Cue): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (cue === 'chime') [880, 1320, 1760].forEach((f, i) => this.tone(f, 'sine', t + i * 0.06, 1.4, 0.08));
    if (cue === 'murmur') this.tone(330 + Math.random() * 60, 'triangle', t, 0.25, 0.03);
    if (cue === 'squish') this.tone(140, 'square', t, 0.09, 0.05, 50);
    if (cue === 'rumble') this.tone(55, 'sawtooth', t, 0.7, 0.07, 35, 300);
    if (cue === 'choir') [262, 330, 392, 523].forEach((f, i) => this.tone(f, 'sine', t + i * 0.12, 2.6, 0.05));
  }

  private tone(freq: number, type: OscillatorType, at: number, dur: number, vol: number, toFreq?: number, cutoff?: number): void {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, at + dur);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    let out: AudioNode = g;
    if (cutoff) { const f = ctx.createBiquadFilter(); f.frequency.value = cutoff; g.connect(f); out = f; }
    o.connect(g);
    out.connect(this.master!);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  /** A quiet, slowly breathing low pad under everything. */
  private drone(): void {
    const ctx = this.ctx!, g = ctx.createGain(), lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    g.gain.value = 0.025;
    lp.frequency.value = 420;
    lfo.frequency.value = 0.08;
    depth.gain.value = 0.012;
    lfo.connect(depth).connect(g.gain);
    for (const f of [73.4, 110, 110.6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); }
    lp.connect(g).connect(this.master!);
    lfo.start();
  }
}
