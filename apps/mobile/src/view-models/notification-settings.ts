import type { MyProfile, UpdateProfileInput } from '@campus-ball/shared/contract';

export type NotificationPreferenceKey = keyof Pick<UpdateProfileInput,
  | 'matchCallsNotificationsEnabled'
  | 'checkInNotificationsEnabled'
  | 'squadReachNotificationsEnabled'
  | 'resultsNotificationsEnabled'
  | 'squadAdminNotificationsEnabled'>;

export const notificationCategories: ReadonlyArray<{
  key: NotificationPreferenceKey;
  title: string;
  detail: string;
}> = [
  { key: 'matchCallsNotificationsEnabled', title: 'Match calls & reminders', detail: 'New balls, lock confirmations, kickoff reminders, and lineup changes.' },
  { key: 'checkInNotificationsEnabled', title: 'Check-in', detail: 'Prompts to check in when you arrive.' },
  { key: 'squadReachNotificationsEnabled', title: 'Squad asks & pings', detail: 'Near-full alerts and direct RSVP reminders from your squad.' },
  { key: 'resultsNotificationsEnabled', title: 'Results & ratings', detail: 'Reported results, disputes, ratings, and MVP updates.' },
  { key: 'squadAdminNotificationsEnabled', title: 'Squad admin', detail: 'Invitations, membership, visibility, and guest requests.' },
];

export function notificationSettingsSummary(profile: Pick<MyProfile,
  'matchNotificationsEnabled' | NotificationPreferenceKey>): string {
  if (!profile.matchNotificationsEnabled) return 'Off';
  const disabled = notificationCategories.filter(({ key }) => profile[key] === false).length;
  return disabled === 0 ? 'All on' : String(disabled) + ' off';
}
