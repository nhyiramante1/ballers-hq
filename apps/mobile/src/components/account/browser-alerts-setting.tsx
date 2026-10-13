import { useState } from 'react';

import { SettingsRow } from '@/components/account/settings-group';
import { ActionButton } from '@/components/ui/action-button';
import {
  browserPushState,
  currentBrowserPushEnvironment,
  requestBrowserAlerts,
  type BrowserPushEnvironment,
  type BrowserPushState,
} from '@/lib/web-push';

export type BrowserAlertsCopy = {
  title: string;
  detail: string;
  action?: string;
};

export function browserAlertsCopy(state: BrowserPushState): BrowserAlertsCopy | null {
  switch (state) {
    case 'hidden':
      return null;
    case 'offer':
      return {
        title: 'Get match alerts in this browser',
        detail: 'Know when a match is called, nearly full, or needs your answer—even when Ballers HQ is closed.',
        action: 'Turn on browser alerts',
      };
    case 'requesting':
      return {
        title: 'Get match alerts in this browser',
        detail: 'Your browser will ask whether Ballers HQ may send alerts.',
        action: 'Asking…',
      };
    case 'on':
      return { title: 'Browser alerts are on', detail: 'This browser may receive important match updates.' };
    case 'dismissed':
      return { title: 'Browser alerts are not on', detail: 'You can try again after reopening Ballers HQ.' };
    case 'blocked':
      return { title: 'Browser alerts are blocked', detail: 'Allow notifications in your browser settings to turn them on.' };
    case 'needs-home-screen':
      return {
        title: 'Add Ballers HQ to your Home Screen',
        detail: 'Open it from your Home Screen, then return here to turn on browser alerts.',
      };
    case 'unsupported':
      return { title: 'Browser alerts are unavailable', detail: 'This browser cannot receive Ballers HQ alerts.' };
    case 'error':
      return { title: 'Browser alerts could not be changed', detail: 'Reopen Account and try again.' };
  }
}

export function BrowserAlertsSettingView({ state, onEnable }: {
  state: BrowserPushState;
  onEnable: () => void;
}) {
  const copy = browserAlertsCopy(state);
  if (!copy) return null;
  return (
    <SettingsRow title={copy.title} detail={copy.detail}>
      {copy.action && (
        <ActionButton
          label={copy.action}
          disabled={state === 'requesting'}
          onPress={onEnable}
        />
      )}
    </SettingsRow>
  );
}

export function BrowserAlertsSetting({ environment }: { environment?: BrowserPushEnvironment }) {
  const [state, setState] = useState(() => browserPushState(environment ?? currentBrowserPushEnvironment()));

  async function enable() {
    if (state !== 'offer') return;
    setState('requesting');
    setState(await requestBrowserAlerts(environment ?? currentBrowserPushEnvironment()));
  }

  return <BrowserAlertsSettingView state={state} onEnable={() => { void enable(); }} />;
}
