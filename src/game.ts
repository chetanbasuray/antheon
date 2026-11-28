import { makeEraRun } from './ai/eraClient';
import { EraScheduler, eraLogEntry, pickUnlock } from './ai/eras';
import type { Models } from './ai/firebase';
import { GospelScheduler, gospelLogEntry, makeGospelRun } from './ai/gospels';
import { makePriestCall } from './ai/priestClient';
import { PriestQueue, summarizeEvents, type PriestCall } from './ai/priestQueue';
import { HybridStats } from './ai/stats';
import { clearSave, loadSave, writeSave } from './persist';
import type { ColonyScene } from './scenes/ColonyScene';
import { sanitizeAltarText, splitIntoTablets } from './sim/altar';
import type { EraResult, GameEvent, Gospel, LogEntry } from './types';
import type { Sound } from './sound';
import type { Hud } from './ui/hud';

const FIRST_AGE = 'The First Age';
const KEEP_GOSPELS = 20;
const TABLET_GAP_MS = 700;

export function startGame(scene: ColonyScene, models: Models, hud: Hud, sound: Sound): void {
  const save = loadSave();
  const ages: EraResult[] = save?.ages ?? [];
  const lastLines: string[] = [];
  const ageName = () => ages.at(-1)?.ageName ?? FIRST_AGE;
  const gospelBook: Gospel[] = save?.gospels ?? [];
  const persist = () => writeSave({ ages, mood: scene.colony.mood, gospels: gospelBook });
  if (save) scene.colony.addMood(save.mood);
  hud.setAge(ageName());
  hud.setAges(ages);
  hud.setMood(scene.colony.mood);
  for (const a of ages) scene.events.emit('era', a, true);

  const stats = new HybridStats();
  let commandment = gospelBook.at(-1)?.commandment;
  for (const g of gospelBook) hud.addLog(gospelLogEntry(g, Date.now()), g);
  const priestCall = makePriestCall(models.priestModel, () => ({ ageName: ageName(), mood: scene.colony.mood, lastLines, prophecy: ages.at(-1)?.prophecy, commandment }));
  const timedCall: PriestCall = async events => {
    const t = performance.now();
    const r = await priestCall(events);
    stats.latency(r.source, performance.now() - t);
    return r;
  };
  const queue = new PriestQueue(
    timedCall,
    (reply, source, events) => {
      stats.reply(source);
      sound.play('murmur');
      scene.colony.applyAction(reply.action, reply.target);
      scene.colony.addMood(reply.moodDelta);
      scene.say(reply.speech, source);
      lastLines.push(reply.speech);
      if (lastLines.length > 3) lastLines.shift();
      const entry: LogEntry = { at: Date.now(), speech: reply.speech, source, events: summarizeEvents(events) };
      hud.addLog(entry);
      hud.setMood(scene.colony.mood);
      eras.record(entry);
      gospels.record(entry);
      persist();
    },
    Date.now,
  );

  const runEra = makeEraRun(models.eraModel, ageName, () => ages.at(-1)?.prophecy);
  const eras = new EraScheduler({
    eraMs: (Number(new URLSearchParams(location.search).get('era')) || 300) * 1000,
    // era calls take priority: no priest call starts while one is in flight
    run: async log => {
      queue.setEraBusy(true);
      const t = performance.now();
      try { const r = await runEra(log); stats.era(performance.now() - t); return r; } finally { queue.setEraBusy(false); }
    },
    onEra: r => {
      const era = { ...r, unlock: pickUnlock(ages.map(a => a.unlock), r.unlock) };
      ages.push(era);
      hud.setAge(era.ageName);
      hud.setAges(ages);
      hud.showChronicle(era);
      hud.addLog(eraLogEntry(era, Date.now()));
      scene.events.emit('era', era, false);
      sound.play('choir');
      persist();
    },
    isOnline: () => navigator.onLine,
    now: Date.now,
  });

  let failing = false;
  const runGospel = makeGospelRun(models.gospelModel, ageName);
  const gospels = new GospelScheduler({
    run: async lines => { const t = performance.now(); const g = await runGospel(lines); stats.gospel(performance.now() - t); return g; },
    onGospel: g => {
      failing = false;
      commandment = g.commandment;
      gospelBook.push(g);
      if (gospelBook.length > KEEP_GOSPELS) gospelBook.shift();
      persist();
      hud.showGospel(g);
      hud.addLog(gospelLogEntry(g, Date.now()), g);
      sound.play('chime');
    },
    // one log line per failure streak, not one every retry
    onFail: n => {
      if (failing) return;
      failing = true;
      hud.addLog({ at: Date.now(), source: 'cloud', speech: 'The heavens did not answer. The priest will ask again.', events: `gospel request failed · ${n} priest lines wait for the retry` });
    },
    isOnline: () => navigator.onLine,
    now: Date.now,
  });

  const CUE = { tablet: 'chime', cursor_shake: 'rumble', squish: 'squish' } as const;
  scene.events.on('game-event', (e: GameEvent) => {
    if (e.kind in CUE) sound.play(CUE[e.kind as keyof typeof CUE]);
    queue.push(e);
  });

  const showOnline = () => { scene.setOffline(!navigator.onLine); hud.setOffline(!navigator.onLine); };
  addEventListener('online', showOnline);
  addEventListener('offline', showOnline);
  if (!navigator.onLine) showOnline();

  let hudAt = 0;
  scene.events.on('update', (time: number) => {
    queue.tick();
    void eras.tick();
    if (!eras.isRunning()) void gospels.tick();
    if (time - hudAt < 250) return;
    hudAt = time;
    const due = eras.pendingCount() > 0;
    hud.setCountdown(eras.msUntilNext(), eras.isRunning() ? 'writing' : due ? 'waiting' : 'counting');
    hud.setStats(stats.view());
  });

  hud.onAltar(text => {
    splitIntoTablets(sanitizeAltarText(text)).forEach((chunk, i) => scene.time.delayedCall(i * TABLET_GAP_MS, () => scene.dropTablet(chunk)));
  });
  hud.onReset(() => { if (confirm('Abandon this colony and found a new one?')) { clearSave(); location.reload(); } });

  // demo control: E ends the era now (ignored while typing at the altar)
  addEventListener('keydown', e => {
    if ((e.key === 'e' || e.key === 'E') && !(e.target instanceof HTMLInputElement)) eras.endNow();
  });
}
