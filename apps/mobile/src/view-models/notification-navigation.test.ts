import { describe, expect, it, vi } from 'vitest';

import { MATCH_CHECK_IN_NOTIFICATION_ACTION } from '@campus-ball/shared/reminders';
import { notificationDestination, notificationResponseDestination, notificationRoute } from './notification-navigation';

describe('notificationRoute', () => {
  it('opens recruiting directly without resolving it as a match slug', () => {
    expect(notificationRoute({ url: '/recruiting' })).toBe('/recruiting');
    expect(notificationDestination({ url: '/recruiting' }, vi.fn())).toBe('/recruiting');
    expect(notificationRoute({ url: '/recruiting?redirect=/account' })).toBeNull();
  });
  it('opens an OG nudge at the explicit check-in screen and refuses unsafe paths', () => {
    const url = '/check-in/11111111-1111-4111-a111-111111111111', refresh = vi.fn();
    const data = { url, kind: 'og_check_in' };
    expect(notificationResponseDestination(data, 'default', refresh)).toBe(url);
    expect(refresh).not.toHaveBeenCalled();
    expect(notificationRoute({ url, kind: 'other' })).toBeNull();
    expect(notificationRoute({ url: '/check-in/../../account', kind: 'og_check_in' })).toBeNull();
  });
  it('opens only a UUID rating route and never swallows it as a focused match refresh', () => {
    const url = '/rate/11111111-1111-4111-a111-111111111111';
    const refresh = vi.fn().mockReturnValue(true);
    expect(notificationRoute({ url })).toBe(url);
    expect(notificationDestination({ url }, refresh)).toBe(url);
    expect(refresh).not.toHaveBeenCalled();
    expect(notificationRoute({ url: '/rate/../account' })).toBeNull();
    expect(notificationRoute({ url: `${url}?redirect=https://example.com` })).toBeNull();
    expect(notificationResponseDestination({ url }, MATCH_CHECK_IN_NOTIFICATION_ACTION, refresh)).toBeNull();
  });
  it('opens the explicit internal match route', () => {
    expect(notificationRoute({ url: '/m/ball_123' })).toBe('/m/ball_123');
  });

  it('keeps old slug-only notifications useful during rollout', () => {
    expect(notificationRoute({ slug: 'ball-123' })).toBe('/m/ball-123');
  });

  it('opens the one non-match route used for squad-change notices', () => {
    expect(notificationRoute({ url: '/squads' })).toBe('/squads');
  });

  it('refuses unrelated and malformed destinations', () => {
    expect(notificationRoute({ url: 'https://example.com' })).toBeNull();
    expect(notificationRoute({ url: '/account' })).toBeNull();
    expect(notificationRoute({ url: '/squads/private-team' })).toBeNull();
    expect(notificationRoute({ slug: '../account' })).toBeNull();
    expect(notificationRoute(null)).toBeNull();
  });
});

describe('notificationDestination', () => {
  it('refreshes a focused matching screen instead of stacking the same match route', () => {
    const refresh = vi.fn(() => true);

    expect(notificationDestination({ url: '/m/phi-chi-tonight' }, refresh)).toBeNull();
    expect(refresh).toHaveBeenCalledWith('phi-chi-tonight');
  });

  it('keeps the safe route when no focused screen handles the match', () => {
    const refresh = vi.fn(() => false);

    expect(notificationDestination({ slug: 'another-match' }, refresh)).toBe('/m/another-match');
  });

  it('does not pass a squad route to the focused-match refresh seam', () => {
    const refresh = vi.fn(() => false);

    expect(notificationDestination({ url: '/squads' }, refresh)).toBe('/squads');
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("the I'm here notification action", () => {
  it('opens the match resolver with a check-in intent, even when that match is focused', () => {
    const refresh = vi.fn(() => true);
    expect(notificationResponseDestination(
      { slug: 'phi-chi-tonight' }, MATCH_CHECK_IN_NOTIFICATION_ACTION, refresh,
    )).toBe('/m/phi-chi-tonight?checkin=1');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('refuses a non-match or malformed action payload', () => {
    expect(notificationResponseDestination(
      { url: '/squads' }, MATCH_CHECK_IN_NOTIFICATION_ACTION, vi.fn(),
    )).toBeNull();
    expect(notificationResponseDestination(
      { slug: '../account' }, MATCH_CHECK_IN_NOTIFICATION_ACTION, vi.fn(),
    )).toBeNull();
  });
});
