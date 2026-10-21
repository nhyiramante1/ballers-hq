import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
const seams = vi.hoisted(() => ({ effects: [] as Array<() => unknown>,
  me: vi.fn(), checkIn: vi.fn(), nudge: vi.fn(), list: vi.fn() }));
vi.mock('react', async original => ({ ...await original<typeof import('react')>(), useEffect: (fn: () => unknown) => { seams.effects.push(fn); } }));
vi.mock('react-native', async original => ({ ...await original<object>(), Platform: { OS: 'ios', select: (values: Record<string, unknown>) => values.ios ?? values.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } }));
vi.mock('expo-location', () => ({ PermissionStatus: { GRANTED: 'granted' }, Accuracy: { High: 4 },
  hasServicesEnabledAsync: async () => true, getForegroundPermissionsAsync: async () => ({ status: 'granted' }),
  getCurrentPositionAsync: async () => ({ coords: { latitude: 42, longitude: -85, accuracy: 1 } }) }));
vi.mock('expo-notifications', () => ({ scheduleNotificationAsync: seams.nudge }));
vi.mock('@/hooks/use-match-api', () => ({ useMatchApi: () => ({ listMatches: seams.list, me: seams.me, checkIn: seams.checkIn }) }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({}) }));
import { AutomaticCheckInRuntime } from './automatic-check-in-runtime';
beforeEach(() => {
  seams.effects = []; vi.clearAllMocks();
  seams.list.mockResolvedValue([{ id: '11111111-1111-4111-a111-111111111111', slug: 'game', status: 'live', kickoffAt: new Date().toISOString(), durationMin: 90,
    venue: { name: 'Campus Field', lat: 42, lng: -85, checkinRadiusM: 120 }, viewer: { rsvp: 'in', canCheckIn: true, hasCheckedIn: false } }]);
  seams.checkIn.mockResolvedValue({}); seams.nudge.mockResolvedValue('notification');
});
it.each([[true, null], [true, 'earned'], [false, null]] as const)('runtime founder=%s stamp=%s gates the real API call', async (isFoundingMember, ogBadgeRevealedAt) => {
  seams.me.mockResolvedValue({ isFoundingMember, ogBadgeRevealedAt });
  renderToStaticMarkup(createElement(AutomaticCheckInRuntime));
  const cleanup = seams.effects[0]!() as () => void;
  const eligible = isFoundingMember && !ogBadgeRevealedAt;
  await vi.waitFor(() => expect(eligible ? seams.nudge : seams.checkIn).toHaveBeenCalledTimes(1));
  expect(eligible ? seams.checkIn : seams.nudge).not.toHaveBeenCalled();
  if (eligible) expect(seams.nudge).toHaveBeenCalledWith({ content: { title: 'Claim your OG badge',
    body: "You're at Campus Field. Tap to check in and claim your OG badge.",
    data: { url: '/check-in/11111111-1111-4111-a111-111111111111', kind: 'og_check_in' } }, trigger: null });
  cleanup();
});
it('does not silently check in when badge eligibility cannot be loaded', async () => {
  seams.me.mockRejectedValue(new Error('offline'));
  renderToStaticMarkup(createElement(AutomaticCheckInRuntime));
  const cleanup = seams.effects[0]!() as () => void;
  await vi.waitFor(() => expect(seams.me).toHaveBeenCalledTimes(1));
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(seams.checkIn).not.toHaveBeenCalled();
  expect(seams.nudge).not.toHaveBeenCalled();
  cleanup();
});
