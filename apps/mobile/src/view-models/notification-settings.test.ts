import { describe, expect, it } from 'vitest';
import { notificationSettingsSummary } from './notification-settings';

const preferences = {
  matchNotificationsEnabled: true,
  matchCallsNotificationsEnabled: true,
  checkInNotificationsEnabled: true,
  squadReachNotificationsEnabled: true,
  resultsNotificationsEnabled: true,
  squadAdminNotificationsEnabled: true,
};

describe('notification settings summary', () => {
  it('derives master-off, all-on, and disabled category counts', () => {
    expect(notificationSettingsSummary(preferences)).toBe('All on');
    expect(notificationSettingsSummary({ ...preferences, resultsNotificationsEnabled: false })).toBe('1 off');
    expect(notificationSettingsSummary({ ...preferences, matchNotificationsEnabled: false })).toBe('Off');
  });
});
