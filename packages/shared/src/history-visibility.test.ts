import { describe, expect, it } from 'vitest';
import { canRemoveFromHistory, historyRemovalAvailableAt, NOT_PLAYED_UNDO_MS } from './history-visibility';
describe('cancelled history removal policy', () => {
  const cancelled = new Date('2026-10-19T12:00Z');
  it('opens exactly when the not-played undo closes', () => {
    const availableAt = historyRemovalAvailableAt(cancelled, cancelled);
    expect(availableAt.getTime()).toBe(cancelled.getTime() + NOT_PLAYED_UNDO_MS);
    const base = { cancelled: true, controller: true, availableAt };
    expect(canRemoveFromHistory({ ...base, now: new Date(availableAt.getTime() - 1) })).toBe(false);
    expect(canRemoveFromHistory({ ...base, now: availableAt })).toBe(true);
  });
  it('allows an ordinary called-off cancellation, which has no undo operation', () => {
    expect(historyRemovalAvailableAt(cancelled)).toEqual(cancelled);
    expect(canRemoveFromHistory({ cancelled: true, controller: true, availableAt: cancelled, now: cancelled })).toBe(true);
  });
  it('never offers removal of live, hidden, non-controller or legacy payloads', () => {
    const base = { cancelled: true, controller: true, availableAt: cancelled, now: cancelled };
    expect(canRemoveFromHistory({ ...base, controller: false })).toBe(false);
    expect(canRemoveFromHistory({ ...base, cancelled: false })).toBe(false);
    expect(canRemoveFromHistory({ ...base, hiddenAt: cancelled })).toBe(false);
    expect(canRemoveFromHistory({ ...base, availableAt: null })).toBe(false);
  });
});
