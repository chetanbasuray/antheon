import type { GenerativeModel } from 'firebase/ai';
import { UNLOCKS, VERDICTS, type EraResult, type LogEntry, type Unlock, type Verdict } from '../types';
import { eraPrompt } from './prompts';

const MAX_WORDS = 250;

/** Throws on any invalid result so EraScheduler requeues the era. */
export function makeEraRun(model: GenerativeModel, getAgeName: () => string, getProphecy: () => string | undefined = () => undefined): (log: LogEntry[]) => Promise<EraResult> {
  return async log => {
    const { response } = await model.generateContent(eraPrompt(getAgeName(), log, getProphecy()));
    const r = JSON.parse(response.text()) as Record<string, unknown>;
    const str = (k: string) => {
      const v = r[k];
      if (typeof v !== 'string' || !v.trim()) throw new Error(`era result: bad ${k}`);
      return v.trim();
    };
    const unlock = str('unlock') as Unlock;
    if (!UNLOCKS.includes(unlock)) throw new Error(`era result: unknown unlock ${unlock}`);
    const verdict = VERDICTS.includes(r.verdict as Verdict) ? r.verdict as Verdict : undefined;
    return {
      ...(verdict && { verdict }),
      title: str('title'),
      chronicle: str('chronicle').split(/\s+/).slice(0, MAX_WORDS).join(' '),
      ageName: str('ageName'),
      unlock,
      prophecy: str('prophecy'),
    };
  };
}
