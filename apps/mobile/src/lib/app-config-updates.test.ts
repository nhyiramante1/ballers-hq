import { describe, expect, it } from 'vitest';

import eas from '../../eas.json';
import packageJson from '../../package.json';
import appConfig from '../../app.config';

const config = appConfig({ config: {} } as never);

describe('EAS Update build and runtime configuration', () => {
  it('pins the Expo SDK 57 updates native module', () => {
    expect(packageJson.dependencies?.['expo-updates']).toBe('~57.0.22');
  });

  it('targets the configured EAS project without blocking native startup', () => {
    expect(config.updates).toEqual(expect.objectContaining({
      url: 'https://u.expo.dev/6060896f-7791-46df-aa93-c51ef1d05818',
      checkAutomatically: 'NEVER',
      fallbackToCacheTimeout: 0,
    }));
  });

  it('uses a native fingerprint as the update compatibility boundary', () => {
    expect(config.runtimeVersion).toEqual({ policy: 'fingerprint' });
  });

  it('separates internal preview and TestFlight production channels', () => {
    expect(eas.build?.preview?.channel).toBe('preview');
    expect(eas.build?.production?.channel).toBe('production');
  });
});
