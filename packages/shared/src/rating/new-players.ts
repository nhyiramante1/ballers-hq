/** Only newly available, still-unrated candidates count; choosing to skip an existing player
 * is not an invitation to keep prompting. All times are authoritative server timestamps. */
export function newPlayersToRate(input: {
  lastSubmittedAt: number | null;
  ratedUserIds: ReadonlySet<string>;
  candidates: readonly { userId: string | null; eligible: boolean; addedAt: number | null; presentAt: number | null }[];
}): number {
  const lastSubmittedAt = input.lastSubmittedAt;
  if (lastSubmittedAt === null) return 0;
  return new Set(input.candidates.filter(candidate =>
    candidate.eligible && candidate.userId !== null && !input.ratedUserIds.has(candidate.userId) &&
    Math.max(candidate.addedAt ?? -Infinity, candidate.presentAt ?? -Infinity) > lastSubmittedAt,
  ).map(candidate => candidate.userId)).size;
}
