export type LateCandidateCheck = {
  firstSubmittedAt: number;
  candidates: readonly {
    availableAt: number;
    offered: boolean;
    rated: boolean;
    seenAt: number | null;
  }[];
};

/** Skipping an original candidate is allowed; a newly offered one needs a fresh opportunity. */
export function lateCandidatesHaveBeenSeen(raters: readonly LateCandidateCheck[]): boolean {
  return raters.every(rater => rater.candidates.every(candidate =>
    !candidate.offered || candidate.availableAt <= rater.firstSubmittedAt || candidate.rated ||
    (candidate.seenAt !== null && candidate.seenAt >= candidate.availableAt),
  ));
}
