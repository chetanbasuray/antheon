export type PriestAction = 'flee' | 'worship' | 'build_shrine' | 'mass_prayer' | 'declare_heresy' | 'celebrate' | 'mourn' | 'ignore';
export const PRIEST_ACTIONS: PriestAction[] = ['flee', 'worship', 'build_shrine', 'mass_prayer', 'declare_heresy', 'celebrate', 'mourn', 'ignore'];
export type PriestTarget = 'cursor' | 'tablet' | 'nest';
export const PRIEST_TARGETS: PriestTarget[] = ['cursor', 'tablet', 'nest'];
/** moodDelta is an integer in -2..2 */
export interface PriestReply { speech: string; action: PriestAction; target?: PriestTarget; moodDelta: number }
export type Source = 'local' | 'cloud' | 'fallback' | 'unknown';
export type EventKind = 'cursor_near' | 'cursor_shake' | 'cursor_rest' | 'squish' | 'tablet' | 'sigil';
/** at = ms timestamp */
/** image = base64 PNG of a sigil drawn in the sky */
export interface GameEvent { kind: EventKind; at: number; text?: string; image?: string }
export type Unlock = 'paperclip_monument' | 'sugar_temple' | 'leaf_banners' | 'crumb_pyramid' | 'tunnel_cathedral' | 'cursor_idol';
export const UNLOCKS: Unlock[] = ['paperclip_monument', 'sugar_temple', 'leaf_banners', 'crumb_pyramid', 'tunnel_cathedral', 'cursor_idol'];
export type Verdict = 'fulfilled' | 'broken' | 'unclear';
export const VERDICTS: Verdict[] = ['fulfilled', 'broken', 'unclear'];
/** verdict = how the scribe judged the previous era's prophecy (absent for the first era) */
export interface EraResult { title: string; chronicle: string; ageName: string; unlock: Unlock; prophecy: string; verdict?: Verdict }
/** A short cloud scripture made from a batch of priest lines; the commandment guides the on-device priest. */
export interface Gospel { title: string; gospel: string; commandment: string; lines: number }
/** events = coalesced summary, e.g. "3 shakes, 1 squish" */
export interface LogEntry { at: number; speech: string; source: Source; events: string }
