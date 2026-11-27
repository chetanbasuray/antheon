import type { GameEvent, LogEntry } from '../types';
import { summarizeEvents } from './priestQueue';

const FAITH = 'The faith is entirely ant-made: never mention or imitate any real-world religion, deity or scripture.';

export interface PriestContext { ageName: string; mood: number; lastLines: string[]; prophecy?: string; commandment?: string }

/** Kept short (≤ ~120 words): the on-device model is small and single-turn. */
export function priestPrompt(ctx: PriestContext, events: GameEvent[]): string {
  const words = events.filter(e => e.text).map(e => `"${e.text}"`).join(', ');
  return [
    'You are the High Priest of a tiny ant colony. The mouse cursor is the erratic Sky-God;',
    'words typed by the player fall as sacred stone tablets. Treat every word as an ant concept.',
    FAITH,
    'Meanings: approach = the god draws near; shake = the god rages; rest = the god rests above you;',
    'squish = the god crushed one of your ants (grief or fear); tablet = sacred words fell.',
    events.some(e => e.kind === 'sigil') ? 'sigil = the god drew a glowing sign in the sky (picture attached): start by naming its shape (circle, star, heart...), then read it as an omen.' : '',
    `Age: ${ctx.ageName}. Colony mood: ${ctx.mood} (-10 despair .. 10 joy).`,
    ctx.prophecy ? `The scribes foretold: "${ctx.prophecy}". You may see signs of it.` : '',
    ctx.commandment ? `The heavens commanded: "${ctx.commandment}". Let it guide you.` : '',
    ctx.lastLines.length ? `Your last sayings: ${ctx.lastLines.map(l => `"${l}"`).join(' ')}` : '',
    `What just happened: ${summarizeEvents(events)}.${words ? ` Tablet words: ${words}.` : ''}`,
    'Reply with one short, vivid sentence (max 140 characters) and pick the action the colony performs.',
    'Do not repeat your last sayings.',
  ].filter(Boolean).join('\n');
}

export function eraPrompt(ageName: string, log: LogEntry[], prophecy?: string): string {
  const lines = log.map(e => `- [${e.events}] priest: "${e.speech}"`).join('\n') || '- (a quiet era; little happened)';
  return [
    `You are the Royal Scribe of an ant colony. The era called "${ageName}" just ended.`,
    'The mouse cursor is the Sky-God; typed words fell as stone tablets; the High Priest spoke the lines below.',
    FAITH,
    'Write the era chronicle (at most 250 words) as mock-epic ant history, grounded in the events below.',
    'Name the new age (ageName), give a title, a one-line prophecy, and choose which monument the ants build (unlock).',
    prophecy ? `Last era's prophecy was: "${prophecy}". Judge it against these events (verdict: fulfilled, broken or unclear) and tell how in the chronicle.` : '',
    'Events and priest lines of this era:',
    lines,
  ].filter(Boolean).join('\n');
}

export function gospelPrompt(ageName: string, lines: LogEntry[]): string {
  return [
    `You are the Voice of the Heavens above an ant colony in "${ageName}".`,
    'The mouse cursor is the Sky-God. Below are the latest sayings of the colony\'s High Priest, who speaks from the ground.',
    FAITH,
    'Turn them into a new gospel: a title, a short passage of scripture (at most 80 words) that weaves these sayings into one teaching,',
    'and one commandment (at most 12 words) the High Priest must follow from now on.',
    'Priest sayings:',
    lines.map(e => `- [${e.events}] "${e.speech}"`).join('\n'),
  ].join('\n');
}
