import type { ReceivedRatingResult } from '@campus-ball/shared/contract';

/** Names are available only after reveal; pending thresholds must not leak participation. */
export function revealedRaterNames(result: ReceivedRatingResult | null): readonly string[] | null {
  return result?.status === 'revealed' ? result.raterNames : null;
}

/** Short enough for match detail even when the dedicated list contains ten or more names. */
export function raterCountCopy(names: readonly string[]): string {
  return `${names.length} ${names.length === 1 ? 'teammate' : 'teammates'} rated you.`;
}
