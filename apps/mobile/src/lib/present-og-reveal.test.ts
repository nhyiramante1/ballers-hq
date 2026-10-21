import { describe, expect, it, vi } from 'vitest';
import { createMemoryOgRevealStore } from './og-reveal-store';
import { createOgRevealPresenter } from './present-og-reveal';
const profile = { id: 'founder', isFoundingMember: true, ogBadgeRevealedAt: '2026-10-20T12:00:00Z' };
describe('Home/check-in OG reveal coordination', () => {
  it('shows an already-stamped self-healed profile once, including concurrent Home/check-in calls', async () => {
    const present = createOgRevealPresenter(), store = createMemoryOgRevealStore(), show = vi.fn();
    await Promise.all([present(profile, store, show), present(profile, store, show)]);
    expect(show).toHaveBeenCalledTimes(1);
    await present(profile, store, show);
    await createOgRevealPresenter()(profile, store, show);
    expect(show).toHaveBeenCalledTimes(1);
    expect(await store.read(profile.id)).toBe(profile.ogBadgeRevealedAt);
  });
  it('ignores a non-founder or unearned badge and scopes the marker by account', async () => {
    const present = createOgRevealPresenter(), store = createMemoryOgRevealStore(), show = vi.fn();
    await present({ ...profile, isFoundingMember: false }, store, show);
    await present({ ...profile, ogBadgeRevealedAt: null }, store, show);
    expect(show).not.toHaveBeenCalled();
    await present(profile, store, show);
    await present({ ...profile, id: 'other-founder' }, store, show);
    expect(show).toHaveBeenCalledTimes(2);
  });
});
