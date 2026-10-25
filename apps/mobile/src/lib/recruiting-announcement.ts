import type { MyProfile } from '@campus-ball/shared/contract';
import type { OgRevealStore } from './og-reveal-store';

const presented = new Set<string>();
export const recruitingAnnouncementKey = (accountId: string) => `recruiting-v1.${accountId}`;
/** Shares the platform storage adapter, with a separate feature/account namespace. */
export async function presentRecruitingAnnouncement(profile: MyProfile, real: boolean, store: OgRevealStore,
  show: () => void, active: () => boolean = () => true) {
  if (!real || !profile.recruiting?.code) return false;
  const key = recruitingAnnouncementKey(profile.id);
  if (presented.has(key)) return false;
  const [seen, ogSeen] = await Promise.all([store.read(key),
    profile.isFoundingMember && profile.ogBadgeRevealedAt ? store.read(profile.id) : Promise.resolve(null)]);
  if (!active() || seen || presented.has(key) || (profile.isFoundingMember && profile.ogBadgeRevealedAt && ogSeen !== profile.ogBadgeRevealedAt)) return false;
  presented.add(key);
  show();
  await store.write(key, '1');
  return true;
}
