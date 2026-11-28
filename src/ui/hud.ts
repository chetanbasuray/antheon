import type { StatsView } from '../ai/stats';
import type { EraResult, Gospel, LogEntry, Source, Verdict } from '../types';
import './hud.css';

export const BADGE: Record<Source, string> = { local: '🧠 on-device', cloud: '☁️ cloud', fallback: '📜 fallback', unknown: '? unknown' };
const VERDICT_TEXT: Record<Verdict, string> = {
  fulfilled: 'The last prophecy was fulfilled.',
  broken: 'The last prophecy was broken.',
  unclear: 'The last prophecy remains a mystery.',
};
type Chip = 'checking' | 'ready' | 'downloadable' | 'downloading' | 'unavailable';

const $ = <T extends HTMLElement>(root: ParentNode, sel: string) => root.querySelector(sel) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** DOM overlay: start screen, status chip, age/countdown/mood, priest log, Sky Altar, chronicles. */
export class Hud {
  private root = document.createElement('div');
  private ages: EraResult[] = [];
  private altarHandler: (text: string) => void = () => {};
  private gospel?: Gospel;

  constructor(parent: HTMLElement) {
    this.root.className = 'hud';
    this.root.innerHTML = `
      <header class="bar">
        <div class="age"><span class="age-name">The First Age</span><span class="countdown"></span></div>
        <div class="mood" title="Colony mood"><span>despair</span><i><b></b></i><span>joy</span></div>
        <div class="chip" data-state="checking">checking on-device model…</div>
      </header>
      <p class="offline" role="status" hidden>The heavens are silent (offline). The priest still speaks from this device; the scribes wait for the sky to return.</p>
      <button type="button" class="gospel-banner" hidden></button>
      <aside class="log">
        <section class="meter" aria-label="Hybrid meter">
          <h2>Hybrid meter</h2>
          <div class="split"><i data-k="local"></i><i data-k="cloud"></i><i data-k="fallback"></i></div>
          <p class="meter-rows"></p>
          <p class="meter-share"></p>
        </section>
        <h2>Words of the High Priest</h2><ol aria-live="polite"></ol>
      </aside>
      <form class="altar" autocomplete="off">
        <label for="altar-input">Sky Altar</label>
        <input id="altar-input" maxlength="200" placeholder="Speak, and your words fall as stone…" />
      </form>
      <nav class="tools">
        <button type="button" class="archive-btn">Chronicles (0)</button>
        <button type="button" class="mute-btn" aria-pressed="false">Sound: on</button>
        <button type="button" class="reset-btn">New colony</button>
      </nav>
      <div class="scroll-overlay" hidden><article class="scroll"></article></div>
      <div class="start">
        <div class="start-card">
          <h1>Antheon</h1>
          <p>Fifty ants. One sky-god: your cursor.<br/>Everything you type falls from the heavens as a sacred tablet.</p>
          <button type="button" class="found">Found the colony</button>
          <p class="hint">Shake the cursor, rest it, click an ant, drag in the sky to draw a sign, type at the Sky Altar.</p>
          <p class="touch-note" hidden>Best on desktop Chrome. Here, tap ants and use the Sky Altar.</p>
        </div>
      </div>`;
    parent.appendChild(this.root);
    if (matchMedia('(pointer: coarse)').matches) $(this.root, '.touch-note').hidden = false;
    $(this.root, '.altar').addEventListener('submit', e => {
      e.preventDefault();
      const input = $<HTMLInputElement>(this.root, '#altar-input');
      if (input.value.trim()) this.altarHandler(input.value);
      input.value = '';
    });
    $(this.root, '.archive-btn').addEventListener('click', () => this.showArchive());
    const banner = $(this.root, '.gospel-banner');
    banner.addEventListener('click', () => { if (this.gospel) this.showGospelScroll(this.gospel); });
    banner.addEventListener('animationend', () => { banner.hidden = true; banner.classList.remove('falling'); });
    this.root.addEventListener('click', e => {
      const t = e.target as HTMLElement;
      if (t.matches('.continue')) $(this.root, '.scroll-overlay').hidden = true;
      if (t.matches('[data-age]')) this.showChronicle(this.ages[Number(t.dataset.age)]);
    });
  }

  onStart(fn: () => void): void {
    $(this.root, '.found').addEventListener('click', () => { $(this.root, '.start').remove(); fn(); }, { once: true });
  }
  onAltar(fn: (text: string) => void): void { this.altarHandler = fn; }
  onMute(fn: () => void): void { $(this.root, '.mute-btn').addEventListener('click', fn); }
  setMuted(m: boolean): void {
    const b = $(this.root, '.mute-btn');
    b.textContent = m ? 'Sound: off' : 'Sound: on';
    b.setAttribute('aria-pressed', String(m));
  }
  onReset(fn: () => void): void { $(this.root, '.reset-btn').addEventListener('click', fn); }

  setChip(state: Chip, progress = 0): void {
    const chip = $(this.root, '.chip');
    chip.dataset.state = state;
    chip.textContent = {
      checking: 'checking on-device model…',
      ready: 'on-device model ready',
      downloadable: 'on-device model not downloaded yet: priest uses the cloud',
      downloading: `downloading on-device model ${Math.round(progress * 100)}%`,
      unavailable: 'no on-device model: priest uses the cloud',
    }[state];
  }

  setStats(v: StatsView): void {
    const total = v.local + v.cloud + v.fallback || 1;
    for (const k of ['local', 'cloud', 'fallback'] as const) $(this.root, `.split [data-k=${k}]`).style.flexGrow = String(v[k] / total);
    const sec = (ms: number | null) => (ms === null ? '' : ` · ${(ms / 1000).toFixed(1)} s avg`);
    // a row still at 0 says when it will move, so it doesn't look broken
    const row = (label: string, n: number, ms: number | null, when: string) => `<span>${label}: ${n}${n ? sec(ms) : ` · ${when}`}</span>`;
    $(this.root, '.meter-rows').innerHTML = row('🧠 on-device priest', v.local, v.localMs, 'needs Gemini Nano in Chrome')
      + row('☁️ cloud priest', v.cloud, v.cloudMs, 'when Nano is missing')
      + row('📜 canned lines', v.fallback, null, 'if a reply is unusable')
      + row('☁️ gospels', v.gospels, v.gospelMs, 'every 8–12 priest lines')
      + row('☁️ chronicles written', v.eras, v.eraMs, 'when the era ends (or press E)');
    $(this.root, '.meter-share').textContent = v.local + v.cloud + v.fallback
      ? `${Math.round(v.localShare * 100)}% of the priest's words never left this device` : '';
  }

  setOffline(offline: boolean): void { $(this.root, '.offline').hidden = !offline; }

  setAge(name: string): void { $(this.root, '.age-name').textContent = name; }

  /** status: normal countdown, the scribes writing, or waiting for the network */
  setCountdown(ms: number, status: 'counting' | 'writing' | 'waiting'): void {
    const s = Math.ceil(ms / 1000);
    $(this.root, '.countdown').textContent =
      status === 'writing' ? '☁️ The cloud scribes are writing the chronicle…'
      : status === 'waiting' ? 'The scribes await a sign from the heavens'
      : `era ends in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  setMood(mood: number): void { $(this.root, '.mood b').style.width = `${((mood + 10) / 20) * 100}%`; }

  /** A gospel entry is clickable and opens that gospel again. */
  addLog(e: LogEntry, gospel?: Gospel): void {
    const li = document.createElement('li');
    li.innerHTML = `<span class="badge" data-source="${e.source}">${BADGE[e.source]}</span> <q>${esc(e.speech)}</q><small>${esc(e.events)}${gospel ? ' · click to read' : ''}</small>`;
    if (gospel) {
      li.className = 'readable';
      li.tabIndex = 0;
      li.addEventListener('click', () => this.showGospelScroll(gospel));
      li.addEventListener('keydown', k => { if (k.key === 'Enter') this.showGospelScroll(gospel); });
    }
    const ol = $(this.root, '.log ol');
    ol.prepend(li);
    while (ol.children.length > 30) ol.lastElementChild!.remove();
  }

  /** Non-blocking: the banner falls from the sky and fades; click it while it falls to read. */
  showGospel(g: Gospel): void {
    this.gospel = g;
    const b = $(this.root, '.gospel-banner');
    b.textContent = `☁️ A new gospel descends from the cloud: “${g.title}” (read)`;
    b.classList.remove('falling');
    void b.offsetWidth; // restart the fall if a gospel is already falling
    b.hidden = false;
    b.classList.add('falling');
  }

  private showGospelScroll(g: Gospel): void {
    $(this.root, '.gospel-banner').hidden = true;
    $(this.root, '.scroll').innerHTML = `<p class="kicker">A gospel from the cloud, made from ${g.lines} on-device priest lines</p><h2>${esc(g.title)}</h2>
      <p class="chronicle">${esc(g.gospel)}</p><p class="prophecy">Commandment: ${esc(g.commandment)}</p>
      <button type="button" class="continue">Continue</button>`;
    $(this.root, '.scroll-overlay').hidden = false;
  }

  setAges(ages: EraResult[]): void {
    this.ages = ages;
    $(this.root, '.archive-btn').textContent = `Chronicles (${ages.length})`;
  }

  showChronicle(r: EraResult): void {
    const scroll = $(this.root, '.scroll');
    scroll.innerHTML = `<p class="kicker">The chronicle of ${esc(r.ageName)}</p><h2>${esc(r.title)}</h2>
      ${r.verdict ? `<p class="verdict" data-verdict="${r.verdict}">${VERDICT_TEXT[r.verdict]}</p>` : ''}
      <p class="chronicle">${esc(r.chronicle)}</p><p class="prophecy">“${esc(r.prophecy)}”</p>
      <button type="button" class="continue">Continue</button>`;
    $(this.root, '.scroll-overlay').hidden = false;
  }

  private showArchive(): void {
    const scroll = $(this.root, '.scroll');
    scroll.innerHTML = `<h2>Chronicles</h2>${this.ages.length
      ? `<ol class="archive">${this.ages.map((a, i) => `<li><button type="button" data-age="${i}">${esc(a.ageName)}: ${esc(a.title)}</button></li>`).join('')}</ol>`
      : '<p>No era has ended yet.</p>'}<button type="button" class="continue">Close</button>`;
    $(this.root, '.scroll-overlay').hidden = false;
  }
}
