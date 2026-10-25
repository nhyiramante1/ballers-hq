import { expect, it, vi } from 'vitest';
import { createMockApi } from '@campus-ball/shared/mock';
import { createMemoryOgRevealStore } from './og-reveal-store';
import { presentRecruitingAnnouncement, recruitingAnnouncementKey } from './recruiting-announcement';

async function profile() {
  const p = await createMockApi().me();
  return { ...p, id: crypto.randomUUID(), isFoundingMember: false, ogBadgeRevealedAt: null,
    recruiting: { code: 'ABC234', qualifiedCount: 0, latenessLost: 0, restored: 0, banked: 0, earnedBadges: [] } };
}
it('never announces to the guest demo or a profile without a real code', async () => {
  const p = await profile(), show = vi.fn(), store = createMemoryOgRevealStore();
  await presentRecruitingAnnouncement(p, false, store, show);
  await presentRecruitingAnnouncement({ ...p, recruiting: undefined }, true, store, show);
  expect(show).not.toHaveBeenCalled();
  expect(await store.read(recruitingAnnouncementKey(p.id))).toBeNull();
});
it('announces once across concurrent Home renders and persists a device/account-specific marker', async () => {
  const p = await profile(), show = vi.fn(), store = createMemoryOgRevealStore();
  await Promise.all(Array.from({ length: 4 }, () => presentRecruitingAnnouncement(p, true, store, show)));
  expect(show).toHaveBeenCalledTimes(1);
  expect(await store.read(recruitingAnnouncementKey(p.id))).toBe('1');
  await presentRecruitingAnnouncement(p, true, store, show);
  expect(show).toHaveBeenCalledTimes(1);
  await presentRecruitingAnnouncement({ ...p, id: crypto.randomUUID() }, true, store, show);
  expect(show).toHaveBeenCalledTimes(2);
});
it('respects a previously persisted marker and never consumes a cancelled Home render', async () => {
  const p = await profile(), show = vi.fn(), store = createMemoryOgRevealStore();
  await presentRecruitingAnnouncement(p, true, store, show, () => false);
  expect(show).not.toHaveBeenCalled();
  expect(await store.read(recruitingAnnouncementKey(p.id))).toBeNull();
  await store.write(recruitingAnnouncementKey(p.id), '1');
  await presentRecruitingAnnouncement(p, true, store, show);
  expect(show).not.toHaveBeenCalled();
});
it('lets the OG reveal finish first and offers recruiting on the next Home focus', async () => {
  const p = { ...await profile(), isFoundingMember: true, ogBadgeRevealedAt: '2026-09-01T12:00:00.000Z' };
  const show = vi.fn(), store = createMemoryOgRevealStore();
  await presentRecruitingAnnouncement(p, true, store, show);
  expect(show).not.toHaveBeenCalled();
  await store.write(p.id, p.ogBadgeRevealedAt);
  await presentRecruitingAnnouncement(p, true, store, show);
  expect(show).toHaveBeenCalledTimes(1);
});
