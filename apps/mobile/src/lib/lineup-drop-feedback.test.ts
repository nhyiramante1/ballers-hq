import { beforeEach, describe, expect, it, vi } from 'vitest';

const seams = vi.hoisted(() => ({ impact: vi.fn() }));
vi.mock('expo-haptics', () => ({ impactAsync: seams.impact, ImpactFeedbackStyle: { Light: 'Light' } }));
import { lineupDropFeedback } from './lineup-drop-feedback.native';
import { lineupDropFeedback as nonNativeFeedback } from './lineup-drop-feedback';

beforeEach(() => { seams.impact.mockReset().mockResolvedValue(undefined); });
describe('lineup drop feedback boundary', () => {
  it('requests one light native impact', async () => {
    lineupDropFeedback();
    await vi.waitFor(() => expect(seams.impact).toHaveBeenCalledExactlyOnceWith('Light'));
  });
  it('does not make a successful placement fail when an older binary lacks haptics', async () => {
    seams.impact.mockRejectedValue(new Error('Native module unavailable'));
    expect(() => lineupDropFeedback()).not.toThrow();
    await vi.waitFor(() => expect(seams.impact).toHaveBeenCalledOnce());
  });
  it('does not import native haptics on web or in a non-native runner', () => {
    nonNativeFeedback();
    expect(seams.impact).not.toHaveBeenCalled();
  });
});
