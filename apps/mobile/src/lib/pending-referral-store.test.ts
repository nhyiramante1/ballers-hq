import { afterEach, expect, it, vi } from 'vitest';
import { writePendingReferral } from './pending-referral-store';
afterEach(() => vi.unstubAllGlobals());
it('persists normalized link prefill across a provider redirect and clears after attribution', async () => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) });
  await writePendingReferral('abc234');
  vi.resetModules();
  const restored = await import('./pending-referral-store');
  expect(await restored.readPendingReferral()).toBe('ABC234');
  await restored.writePendingReferral(null);
  expect(await restored.readPendingReferral()).toBeNull();
});
