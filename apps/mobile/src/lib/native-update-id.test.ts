import { describe, expect, it, vi } from 'vitest';
const sdk = vi.hoisted(() => ({ updateId: null as string | null }));
vi.mock('expo-updates', () => sdk);
import { nativeUpdateId } from './native-update-id.native';

describe('native bundle identity', () => {
  it('names the running update, not a downloaded pending update', () => {
    sdk.updateId = 'running-ota-uuid'; expect(nativeUpdateId()).toBe('running-ota-uuid');
    sdk.updateId = null; expect(nativeUpdateId()).toBe('embedded');
  });
});
