import type { PriestCall } from './priestQueue';

/**
 * Every 3 to 7 on-device replies, the priest "consults the heavens": the next call goes to the
 * stronger cloud model. Offline, or if the cloud request fails, the device answers instead.
 */
export function makeRoutedCall(local: PriestCall, cloud: PriestCall, isOnline: () => boolean, rng = Math.random): PriestCall {
  const nextGap = () => 3 + Math.floor(rng() * 5);
  let gap = nextGap(), onDevice = 0;
  return async events => {
    if (onDevice >= gap && isOnline()) {
      onDevice = 0;
      gap = nextGap();
      try { return await cloud(events); } catch { /* fall through to the device */ }
    }
    const r = await local(events);
    if (r.source === 'local') onDevice++;
    return r;
  };
}
