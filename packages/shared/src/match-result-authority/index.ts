export type ResultAuthoritySubject = {
  organizerUserId: string | null;
  resultReportedBy: string | null;
};

export type ResultSideAuthority = {
  controlsHome: boolean;
  controlsAway: boolean;
};

/**
 * A neutral organiser owns result reporting. Ordinary squad matches preserve the
 * established home-reports rule.
 */
export function canReportMatchResult(
  match: Pick<ResultAuthoritySubject, "organizerUserId">,
  actorId: string,
  authority: Pick<ResultSideAuthority, "controlsHome">,
): boolean {
  return match.organizerUserId === null
    ? authority.controlsHome
    : match.organizerUserId === actorId;
}

/**
 * A result filed by the neutral organiser may be challenged by either squad.
 * Legacy and ordinary reports retain the established away-only challenge rule.
 */
export function canChallengeMatchResult(
  match: ResultAuthoritySubject,
  authority: ResultSideAuthority,
): boolean {
  return match.organizerUserId !== null && match.resultReportedBy === match.organizerUserId
    ? authority.controlsHome || authority.controlsAway
    : authority.controlsAway;
}
