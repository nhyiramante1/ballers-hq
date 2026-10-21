import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { createMemoryOgRevealStore } from '@/lib/og-reveal-store';
const seams = vi.hoisted(() => ({ effects: [] as Array<() => void>, push: vi.fn(), store: null as ReturnType<typeof createMemoryOgRevealStore> | null }));
vi.mock('react', async original => ({ ...await original<typeof import('react')>(), useEffect: (fn: () => void) => { seams.effects.push(fn); } }));
vi.mock('expo-router', () => ({ router: { push: seams.push } }));
vi.mock('./use-og-reveal-store', () => ({ useOgRevealStore: () => seams.store }));
import { useHomeOgReveal } from './use-home-og-reveal';
it('Home navigates for a recovered stamp once and persists it before navigating', async () => {
  seams.store = createMemoryOgRevealStore();
  const profile = { id: 'home-self-healed', isFoundingMember: true, ogBadgeRevealedAt: '2026-10-20T12:00:00Z' };
  function Home() { useHomeOgReveal(profile); return null; }
  renderToStaticMarkup(createElement(Home)); seams.effects[0]!();
  await vi.waitFor(() => expect(seams.push).toHaveBeenCalledWith('/og-badge-reveal'));
  expect(await seams.store.read(profile.id)).toBe(profile.ogBadgeRevealedAt);
  renderToStaticMarkup(createElement(Home)); seams.effects[1]!();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(seams.push).toHaveBeenCalledTimes(1);
});
