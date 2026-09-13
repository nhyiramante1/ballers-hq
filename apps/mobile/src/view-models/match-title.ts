/**
 * **What a match is called — CV-185, and it is one answer in one place.**
 *
 * Six screens titled matches by venue, each with its own copy of the decision. A squad match is
 * named by who is playing, so the rule had to change in all six; keeping it here means the hero
 * card, the upcoming rows, the match page, the check-in screen and the notification copy cannot
 * drift apart the way six ternaries would.
 *
 * **Why the venue survives for an in-squad match:** it is the only thing that tells one Tuesday
 * from another. **Why it does not survive a challenge:** the opponent is the entire point, and the
 * venue moves to the line underneath.
 */
export type TitledMatch = {
  squad: { name: string };
  awaySquad?: { name: string } | null;
  venue: { name: string };
};

export function matchTitle(match: TitledMatch): string {
  const away = match.awaySquad ?? null;
  return away === null ? match.venue.name : `${match.squad.name} vs ${away.name}`;
}

/** True when the venue has been displaced from the title and needs saying somewhere else. */
export function venueNeedsSaying(match: TitledMatch): boolean {
  return (match.awaySquad ?? null) !== null;
}
