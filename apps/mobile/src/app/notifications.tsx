import type { MyProfile, UpdateProfileInput } from '@campus-ball/shared/contract';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Switch } from 'react-native';

import { BrowserAlertsSetting } from '@/components/account/browser-alerts-setting';
import { SettingsGroup, SettingsRow } from '@/components/account/settings-group';
import { ThemedText } from '@/components/themed-text';
import { BackButton } from '@/components/ui/back-button';
import { LoadingBall } from '@/components/ui/loading-ball';
import { Screen } from '@/components/ui/screen';
import { useMatchApi } from '@/hooks/use-match-api';
import { webPushRegistrationEnabled } from '@/lib/web-push';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import { isSignedOut } from '@/view-models/sign-in';
import { notificationCategories, type NotificationPreferenceKey } from '@/view-models/notification-settings';

export default function NotificationsScreen() {
  const api = useMatchApi();
  const { returnToChoices } = useExperienceMode();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<NotificationPreferenceKey | 'master' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const leaveToChoices = useCallback(() => returnToChoices(), [returnToChoices]);
  useEffect(() => {
    void api.me().then(setProfile).catch((cause) => {
      if (isSignedOut(cause)) leaveToChoices();
      else setError('Could not load notification settings.');
    }).finally(() => setLoading(false));
  }, [api, leaveToChoices]);

  async function update(key: NotificationPreferenceKey | 'matchNotificationsEnabled', enabled: boolean) {
    if (!profile || saving) return;
    const marker = key === 'matchNotificationsEnabled' ? 'master' : key;
    const previous = profile;
    setSaving(marker);
    setError(null);
    setProfile({ ...profile, [key]: enabled });
    try {
      setProfile(await api.updateProfile({ [key]: enabled } as UpdateProfileInput));
    } catch (cause) {
      if (isSignedOut(cause)) { leaveToChoices(); return; }
      setProfile(previous);
      setError('Could not update notifications. Try again.');
    } finally {
      setSaving(null);
    }
  }

  if (loading) return <Screen placeholder><LoadingBall label="Loading notifications" /></Screen>;
  if (!profile) return <Screen pinnedHeader={<BackButton />}><ThemedText themeColor="warning">{error}</ThemedText></Screen>;
  return (
    <Screen pinnedHeader={<BackButton />}>
      <ThemedText type="title">Notifications</ThemedText>
      {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}
      <SettingsGroup title="DELIVERY">
        <SettingsRow title="Notifications" detail="Turn optional notifications on or off."
          trailing={<Switch accessibilityLabel="Notifications" value={profile.matchNotificationsEnabled}
            disabled={saving !== null} onValueChange={(value) => void update('matchNotificationsEnabled', value)} />} />
        {Platform.OS === 'web' && webPushRegistrationEnabled() && <BrowserAlertsSetting />}
      </SettingsGroup>
      <SettingsGroup title="WHAT YOU GET">
        {notificationCategories.map(({ key, title, detail }) => (
          <SettingsRow key={key} title={title} detail={detail}
            trailing={<Switch accessibilityLabel={title} value={profile[key]}
              disabled={saving !== null || !profile.matchNotificationsEnabled}
              onValueChange={(value) => void update(key, value)} />} />
        ))}
      </SettingsGroup>
      <SettingsGroup title="ALWAYS ON" footnote="These protect matches and your account, so they cannot be turned off.">
        <SettingsRow title="Cancellations" detail="When a ball you are part of is called off." trailing={<ThemedText type="small" themeColor="textSecondary">Required</ThemedText>} />
        <SettingsRow title="Host handovers" detail="When responsibility for a ball moves to you." trailing={<ThemedText type="small" themeColor="textSecondary">Required</ThemedText>} />
        <SettingsRow title="Account & safety" detail="Important changes to your account or safety." trailing={<ThemedText type="small" themeColor="textSecondary">Required</ThemedText>} />
      </SettingsGroup>
    </Screen>
  );
}
