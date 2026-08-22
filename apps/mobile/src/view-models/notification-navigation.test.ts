import { describe, expect, it } from 'vitest';

import { notificationRoute } from './notification-navigation';

describe('notificationRoute', () => {
  it('opens the explicit internal match route', () => {
    expect(notificationRoute({ url: '/m/ball_123' })).toBe('/m/ball_123');
  });

  it('keeps old slug-only notifications useful during rollout', () => {
    expect(notificationRoute({ slug: 'ball-123' })).toBe('/m/ball-123');
  });

  it('refuses unrelated and malformed destinations', () => {
    expect(notificationRoute({ url: 'https://example.com' })).toBeNull();
    expect(notificationRoute({ url: '/account' })).toBeNull();
    expect(notificationRoute({ slug: '../account' })).toBeNull();
    expect(notificationRoute(null)).toBeNull();
  });
});
