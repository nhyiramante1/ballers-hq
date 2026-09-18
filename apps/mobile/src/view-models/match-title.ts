import { matchTitle, venueIsMatchTitle, type TitledMatch } from '@campus-ball/shared/match-title';

/**
 * **What a match is called — one answer, and it no longer lives here.**
 *
 * Six screens titled matches by venue, each with its own copy of the decision, and a squad match is
 * named by who is playing — so the rule had to change in all six. Keeping it in one place is why
 * the hero card, the upcoming rows, the match page and the check-in screen cannot drift apart.
 *
 * **Then the server grew a seventh copy.** Notification bodies restated the same ternary, and Codex
 * Third held that branch on it: *"equality at one commit is not consolidation."* The structural rule
 * now lives in `@campus-ball/shared/match-title`, and **this module is presentation on top of it**
 * rather than a second answer that happens to agree.
 *
 * **Why the venue survives for an in-squad match:** it is the only thing that tells one Tuesday from
 * another. **Why it does not survive a challenge:** the opponent is the entire point, and the venue
 * moves to the line underneath.
 */
export type { TitledMatch };
export { matchTitle };

/**
 * True when the venue has been displaced from the title and needs saying somewhere else.
 *
 * **Derived, not restated.** This is the presentation consequence of the shared structural fact —
 * asking it the other way round — so it cannot disagree with the title it is paired with.
 */
export function venueNeedsSaying(match: TitledMatch): boolean {
  return !venueIsMatchTitle(match);
}
