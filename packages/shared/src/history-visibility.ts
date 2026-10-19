export const NOT_PLAYED_UNDO_MS = 72 * 60 * 60_000;
export const HIDDEN_HISTORY_EVENT = 'match.hidden_from_history';

/** Called-off matches have no restore operation. Not-played snapshots have a 72-hour undo. */
export function historyRemovalAvailableAt(cancelledAt: Date | string, notPlayedAt?: Date | string | null): Date {
  return notPlayedAt == null ? new Date(cancelledAt) : new Date(new Date(notPlayedAt).getTime() + NOT_PLAYED_UNDO_MS);
}
export function canRemoveFromHistory(args: {
  cancelled: boolean; controller: boolean; hiddenAt?: Date | string | null;
  availableAt: Date | string | null; now: Date;
}): boolean {
  return args.cancelled && args.controller && args.hiddenAt == null && args.availableAt != null &&
    args.now.getTime() >= new Date(args.availableAt).getTime();
}
