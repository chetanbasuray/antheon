import { InferenceSource, type GenerativeModel } from 'firebase/ai';
import type { Source } from '../types';
import { cannedReply, validatePriestReply } from './priestReply';
import type { PriestCall } from './priestQueue';
import { priestPrompt, type PriestContext } from './prompts';

/** The badge comes only from what the SDK reports. */
export function toSource(inferenceSource: unknown): Source {
  if (inferenceSource === InferenceSource.ON_DEVICE) return 'local';
  if (inferenceSource === InferenceSource.IN_CLOUD) return 'cloud';
  return 'unknown';
}

/** Request errors (network, 429) propagate so PriestQueue can back off; bad or blocked output → canned fallback. */
export function makePriestCall(model: GenerativeModel, getContext: () => PriestContext): PriestCall {
  return async events => {
    const { response } = await model.generateContent(priestPrompt(getContext(), events));
    let text: string | undefined;
    try { text = response.text(); } catch { /* safety-blocked */ }
    const reply = text === undefined ? null : validatePriestReply(text);
    return reply
      ? { reply, source: toSource(response.inferenceSource) }
      : { reply: cannedReply(events.map(e => e.kind)), source: 'fallback' };
  };
}
