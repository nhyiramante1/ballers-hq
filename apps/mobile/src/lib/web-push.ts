import { Platform } from 'react-native';

export type BrowserPushPermission = 'default' | 'denied' | 'granted';
export type BrowserPushState =
  | 'hidden'
  | 'offer'
  | 'requesting'
  | 'on'
  | 'dismissed'
  | 'blocked'
  | 'needs-home-screen'
  | 'unsupported'
  | 'error';

export type BrowserPushEnvironment = {
  isWeb: boolean;
  registrationEnabled: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  permission: BrowserPushPermission | null;
  requestPermission?: () => Promise<BrowserPushPermission>;
  standalone: boolean;
  iosStandaloneSignal: boolean;
  dismissedThisSession?: boolean;
};

let dismissedThisSession = false;

export function webPushRegistrationEnabled(
  raw = process.env.EXPO_PUBLIC_WEB_PUSH_REGISTRATION_ENABLED,
): boolean {
  return raw === 'true';
}

export function browserPushState(environment: BrowserPushEnvironment): BrowserPushState {
  if (!environment.isWeb || !environment.registrationEnabled) return 'hidden';
  if (!environment.hasServiceWorker || !environment.hasPushManager || environment.permission === null) {
    return environment.iosStandaloneSignal && !environment.standalone
      ? 'needs-home-screen'
      : 'unsupported';
  }
  if (environment.permission === 'granted') return 'on';
  if (environment.permission === 'denied') return 'blocked';
  if (environment.dismissedThisSession) return 'dismissed';
  return 'offer';
}

type WebGlobals = typeof globalThis & {
  Notification?: {
    permission: BrowserPushPermission;
    requestPermission(): Promise<BrowserPushPermission>;
  };
  PushManager?: unknown;
  navigator?: Navigator & { standalone?: boolean };
  matchMedia?: (query: string) => { matches: boolean };
};

export function currentBrowserPushEnvironment(): BrowserPushEnvironment {
  const web = globalThis as WebGlobals;
  const navigator = web.navigator;
  const notification = web.Notification;
  return {
    isWeb: Platform.OS === 'web',
    registrationEnabled: webPushRegistrationEnabled(),
    hasServiceWorker: Boolean(navigator && 'serviceWorker' in navigator),
    hasPushManager: web.PushManager !== undefined,
    permission: notification?.permission ?? null,
    requestPermission: notification ? () => notification.requestPermission() : undefined,
    standalone: Boolean(web.matchMedia?.('(display-mode: standalone)').matches || navigator?.standalone),
    // Safari exposes this boolean on iOS. It is a capability signal, not a browser-version list.
    iosStandaloneSignal: typeof navigator?.standalone === 'boolean',
    dismissedThisSession,
  };
}

export async function requestBrowserAlerts(
  environment = currentBrowserPushEnvironment(),
): Promise<BrowserPushState> {
  const state = browserPushState(environment);
  if (state !== 'offer' || !environment.requestPermission) return state;
  try {
    const permission = await environment.requestPermission();
    if (permission === 'default') dismissedThisSession = true;
    return browserPushState({
      ...environment,
      permission,
      dismissedThisSession: permission === 'default',
    });
  } catch {
    return 'error';
  }
}
