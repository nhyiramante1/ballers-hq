import { MATCH_STATUS, type MatchStatus, type Rsvp } from "../types";

/**
 * The one answer to "will the server accept an action on a match in this state".
 *
 * **This existed three times before it existed once.** `acceptsActions` in
 * `apps/mobile/src/view-models/match.ts`, `acceptsGuestTapIn` in
 * `apps/web/src/view-models/public-match.ts`, and `authedMatchSummary`'s `answerable` in
 * `apps/web/src/view-models/authed-match.ts` each carried their own copy of the same four
 * status names, and `assertGuestTapInAllowed` on the server carried a fourth. Both client
 * copies documented the duplication in their own docblocks and declined to fix it, because
 * `packages/shared` belongs to neither lane; the owner cleared it on 2026-08-16.
 *
 * The duplication was not theoretical. CV-33 and CV-34 were both a client copy of a server
 * rule drifting from it, in opposite directions. The probe on 2026-08-16 then showed the
 * drift is undetectable from the client side alone: mutating the *server* rule left the
 * mobile and web list-based tests passing, because a list can only restate what the
 * implementation it sits next to already believes. One declaration removes the class
 * rather than adding another test that watches for it.
 *
 * ## What the rule is
 *
 * A match accepts actions unless it is unpublished or over. `draft` has not been called
 * yet, `cancelled` was called off, `completed` and `settled` have been played.
 *
 * **`live` is open, deliberately.** The server allows an RSVP right up to `matchEndsAt`
 * — `decideRsvp` refuses nothing until then — because somebody realising at kickoff that
 * they cannot make it should still be able to say so. That frees a place for the waitlist,
 * where silence reads as a no-show instead. CV-34 was this exact status being closed on
 * the web screen while mobile allowed it on the same match at the same instant.
 *
 * ## What this is not
 *
 * It answers a question about *status* only. `decideRsvp` decides over facts — kickoff,
 * duration, cancellation, fullness — and is the authority; this agrees with it about the
 * window and knows nothing about capacity or who the viewer is. Callers that need those
 * still ask the server. A test in `apps/web` binds this to `decideRsvp` so the two cannot
 * drift, which is the check that survives a status being added later.
 */
/**
 * Typed as `MatchStatus[]` rather than `string[]` so a typo here is a compile error.
 *
 * As `readonly string[]` this list accepted any string, and every entry that does not
 * match a real status silently *opens* that status: `"cancelledd"` would leave `cancelled`
 * absent from the closed set, and a cancelled match would start accepting RSVPs, guest
 * tap-ins and roles across every caller at once. That is the whole point of the
 * consolidation working against it — one declaration now stands behind four client call
 * sites, the server and the mock, so a single mistyped character reaches all of them
 * rather than one.
 *
 * `.includes()` works exactly the same on the narrower type; nothing was bought by the
 * wider one.
 */
const CLOSED_STATUSES: readonly MatchStatus[] = ["draft", "cancelled", "completed", "settled"];

export function acceptsMatchActions(status: MatchStatus): boolean {
  return !CLOSED_STATUSES.includes(status);
}

/**
 * Exported so sweep tests iterate the whole domain rather than a literal list. A status
 * added to `MATCH_STATUS` arrives in every test that uses this without anyone remembering
 * to widen an array — the case a hardcoded list cannot cover, and the one most likely to
 * be missed.
 */
export const ALL_MATCH_STATUSES: readonly MatchStatus[] = MATCH_STATUS;

export type RsvpTone = "in" | "conditional" | "waitlist" | "unanswered" | "out";

export type RsvpBadge = {
  label: string;
  tone: RsvpTone;
  /**
   * The state the screen wants the reader to move toward. Exactly one tone carries it, and
   * it is `unanswered` rather than `in`: a reader already in needs no encouragement, and
   * joining is the single most important action in the product.
   */
  nudge: boolean;
};

/**
 * The viewer's own answer, as a badge on the card.
 *
 * **Lives here rather than in a view-model because both surfaces need the same ladder.**
 * The wording already existed three times — `viewerRsvpCopy` on web, `rsvpCopy` in the
 * mobile view-model, and a private `rsvpLabel` inside the mobile `MatchCard` — which is the
 * duplication CN-16 tracks, arriving again in a new place. A badge that means one thing on
 * the phone and another on the web is worse than either.
 *
 * **The badges exist because the section heading used to carry this meaning.** The screen
 * said "N balls you haven't answered" over a list that was unanswered by construction, so
 * the answer never had to appear on a card. A single upcoming list dissolves that heading,
 * and without a badge the state most worth acting on would become the only unlabelled one.
 *
 * **The tones are a ladder, not a palette.** The visual reward increases toward a firm
 * commitment, which is what "encourage people to lock in" has to mean if it is to mean
 * anything beyond a colour: `in` is the only filled badge, and `conditional` sits
 * deliberately adjacent to it as an outline, because a conditional pledge *is* one step
 * short of in rather than a different kind of thing.
 *
 * **`waitlist` is amber and never green.** The person tapped in on a full match, so the
 * intent is recorded but no place is held. Green would tell them they have a place they do
 * not, and manufactured confidence is the exact failure this product exists to remove.
 *
 * **`out` is muted, and that is a decision rather than a leftover.** Saying no is meant to
 * be a clean act — the drop-out rules exist to make it one — so the card states the answer
 * back and does not argue with it.
 */
export function rsvpBadge(rsvp: Rsvp | null): RsvpBadge {
  switch (rsvp) {
    case "in":
      return { label: "You're in", tone: "in", nudge: false };
    case "conditional":
      return { label: "In if it locks", tone: "conditional", nudge: false };
    case "waitlist":
      return { label: "Waitlisted", tone: "waitlist", nudge: false };
    case "out":
      return { label: "You're out", tone: "out", nudge: false };
    case null:
      return { label: "Not answered yet", tone: "unanswered", nudge: true };
  }
}
