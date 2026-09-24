import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/client-build', () => ({ CLIENT_BUILD: null }));

import { appRelease } from './app-release';

describe('appRelease', () => {
  /**
   * The browser demo has no binary, and the contract still wants a version. Saying so beats
   * inventing a number that reads as authoritative in a bug report.
   */
  it('names no build off device, and reports the platform it is on', () => {
    const release = appRelease();

    expect(release.appVersion).toBe('unreleased');
    expect(['ios', 'android', 'web']).toContain(release.platform);
  });
});
