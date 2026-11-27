import { PRIEST_ACTIONS, PRIEST_TARGETS, type EventKind, type PriestAction, type PriestReply, type PriestTarget } from '../types';

const MAX_SPEECH = 140;

/** Model output is untrusted: returns a clean PriestReply or null. */
export function validatePriestReply(raw: unknown): PriestReply | null {
  let v = raw;
  if (typeof v === 'string') {
    try { v = JSON.parse(v); } catch { return null; }
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;

  if (typeof o.speech !== 'string' || !o.speech.trim()) return null;
  if (!PRIEST_ACTIONS.includes(o.action as PriestAction)) return null;

  let speech = o.speech.trim();
  if (speech.length > MAX_SPEECH) speech = speech.slice(0, MAX_SPEECH - 1) + '…';
  const mood = typeof o.moodDelta === 'number' && Number.isFinite(o.moodDelta) ? o.moodDelta : 0;

  const reply: PriestReply = { speech, action: o.action as PriestAction, moodDelta: Math.max(-2, Math.min(2, Math.round(mood))) };
  if (PRIEST_TARGETS.includes(o.target as PriestTarget)) reply.target = o.target as PriestTarget;
  return reply;
}

const CANNED: Record<EventKind, string[]> = {
  cursor_near: ['The Great Pointer draws near! Bow your antennae!', 'Its shadow falls upon the anthill. Be still.', 'The Sky-Arrow watches. Look busy, sisters.'],
  cursor_shake: ['The Great Pointer stirs! Hide the larvae!', 'The heavens quake! To the tunnels!', 'The Sky-Arrow is wroth. Run!'],
  cursor_rest: ['The Pointer rests here. This ground is holy now.', 'It sleeps above us. Build quietly.', 'Mark this spot. The god has chosen it.'],
  squish: ['Sister Crumb has been called to the sky.', 'The heavens took one of us. We will remember.', 'A flat and holy death. Mourn her.'],
  sigil: ['A burning sign in the sky! Interpret it, sisters!', 'The god writes in light. We are not worthy.', 'Copy the sky-mark into the tunnel walls!'],
  tablet: ['A tablet falls! Who can read the sky-marks?', 'The god has spoken in stone. Gather round.', 'Words from above! Carry them to the nest.'],
};

let cannedTurn = 0;
/** Local fallback line for when no model reply is usable. Always 'ignore': reflexes already reacted. */
export function cannedReply(kinds: EventKind[]): PriestReply {
  const lines = CANNED[kinds[kinds.length - 1] ?? 'cursor_near'];
  return { speech: lines[cannedTurn++ % lines.length], action: 'ignore', moodDelta: 0 };
}
