import { describe, expect, it, vi } from 'vitest';

import {
  browserPushState,
  requestBrowserAlerts,
  webPushRegistrationEnabled,
  type BrowserPushEnvironment,
} from './web-push';

const supported = (overrides: Partial<BrowserPushEnvironment> = {}): BrowserPushEnvironment => ({
  isWeb: true,
  registrationEnabled: true,
  hasServiceWorker: true,
  hasPushManager: true,
  permission: 'default',
  standalone: false,
  iosStandaloneSignal: false,
  ...overrides,
});

describe('browser push capability and permission state', () => {
  it('keeps registration off unless the rollout flag is exactly true', () => {
    expect(webPushRegistrationEnabled(undefined)).toBe(false);
    expect(webPushRegistrationEnabled('false')).toBe(false);
    expect(webPushRegistrationEnabled('true')).toBe(true);
    expect(browserPushState(supported({ registrationEnabled: false }))).toBe('hidden');
    expect(browserPushState(supported({ isWeb: false, registrationEnabled: true }))).toBe('hidden');
  });

  it('maps granted, denied and available permission without prompting', () => {
    expect(browserPushState(supported({ permission: 'granted' }))).toBe('on');
    expect(browserPushState(supported({ permission: 'denied' }))).toBe('blocked');
    expect(browserPushState(supported())).toBe('offer');
  });

  it('teaches an unsupported iOS tab to use its Home Screen app', () => {
    expect(browserPushState(supported({
      hasPushManager: false,
      iosStandaloneSignal: true,
      standalone: false,
    }))).toBe('needs-home-screen');
    expect(browserPushState(supported({ hasPushManager: false }))).toBe('unsupported');
  });

  it('requests only from the offer state and suppresses a dismissal for the session', async () => {
    const requestPermission = vi.fn(async () => 'default' as const);
    await expect(requestBrowserAlerts(supported({ requestPermission }))).resolves.toBe('dismissed');
    expect(requestPermission).toHaveBeenCalledOnce();
    const deniedRequest = vi.fn(async () => 'granted' as const);
    await expect(requestBrowserAlerts(supported({
      permission: 'denied',
      requestPermission: deniedRequest,
    }))).resolves.toBe('blocked');
    expect(deniedRequest).not.toHaveBeenCalled();
  });
});
