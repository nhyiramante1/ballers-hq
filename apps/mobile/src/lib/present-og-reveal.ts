import type { OgRevealProfile } from '@/view-models/og-reveal';
import type { OgRevealStore } from './og-reveal-store';

/** Home and a just-finished check-in can race. Claim before any storage I/O. */
export function createOgRevealPresenter() {
  const pending = new Set<string>(), shown = new Set<string>();
  return async (profile: OgRevealProfile, store: OgRevealStore, show: () => void): Promise<boolean> => {
    const at = profile.ogBadgeRevealedAt;
    if (profile.isFoundingMember !== true || !at) return false;
    const key = `${profile.id}:${at}`;
    if (pending.has(key) || shown.has(key)) return false;
    pending.add(key);
    try {
      if (await store.read(profile.id) === at) { shown.add(key); return false; }
      await store.write(profile.id, at);
      show();
      shown.add(key);
      return true;
    } finally { pending.delete(key); }
  };
}
export const presentOgReveal = createOgRevealPresenter();
