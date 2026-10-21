/**
 * Domain vocabulary. Single source of truth for every enum-ish value in the system —
 * the DB schema, the API contract, and both front ends all import from here.
 *
 * FROZEN FILE. Codex must not edit this; ask instead.
 */

export const MATCH_STATUS = [
  "draft",
  "filling",
  "locked",
  "at_risk",
  "live",
  "completed",
  "settled",
  "cancelled",
] as const;
export type MatchStatus = (typeof MATCH_STATUS)[number];

/** Canonical squad-match result, always oriented from the persisted home side. */
export const MATCH_RESULT_OUTCOME = ["home_win", "draw", "away_win"] as const;
export type MatchResultOutcome = (typeof MATCH_RESULT_OUTCOME)[number];

/**
 * `conditional` is the assurance-contract pledge — "I'm in if we hit the threshold".
 * It counts toward the threshold and auto-converts to `in` the moment the match locks.
 */
export const RSVP = ["in", "conditional", "out", "waitlist"] as const;
export type Rsvp = (typeof RSVP)[number];

/** `late` still counts as showing up. Only `no_show` hurts a player's show rate. */
export const ATTENDANCE = ["unknown", "present", "late", "no_show"] as const;
export type Attendance = (typeof ATTENDANCE)[number];

export const PLAYER_SOURCE = ["app", "web_guest", "host_added"] as const;
export type PlayerSource = (typeof PLAYER_SOURCE)[number];

export const ROLE_KIND = ["ball", "cones", "bibs", "pump", "keeper"] as const;
export type RoleKind = (typeof ROLE_KIND)[number];

export const REPORT_KIND = ["flag", "vouch"] as const;
export type ReportKind = (typeof REPORT_KIND)[number];

export const TEAM_MODE = ["auto", "draft", "none"] as const;
export type TeamMode = (typeof TEAM_MODE)[number];

export const TEAM = ["a", "b"] as const;
export type Team = (typeof TEAM)[number];

/**
 * **The squad crests a squad may choose from — 2026-08-26, owner-authorised.**
 *
 * **A fixed set of bundled artwork, deliberately, rather than an upload.** An uploaded crest would
 * need storage, a moderation path under Guideline 1.2, and a privacy-label change — the same three
 * costs that put player avatar upload behind the first release. Choosing from a set has none of
 * them: nothing user-supplied ever reaches another person's screen.
 *
 * **Ids, never URLs.** The database stores `"shield-stripes"`, and each app resolves that to its
 * own bundled asset. A stored URL would tie squad rows to a hosting arrangement and break every
 * crest the day it moved.
 *
 * Absent is a valid state and always will be: squads created before this existed keep their
 * initials, and the picker is an offer rather than a required step in creating a squad.
 */
/**
 * The crest palette — **kit colours, not dashboard colours.**
 *
 * The first version of this list was chosen by running every candidate against a WCAG contrast
 * threshold on both theme backgrounds and keeping whatever passed. That is a rule about *text*,
 * and a crest is not text — but applying it here forced all thirteen into a narrow mid band
 * (every colour landed between 36% and 61% lightness) and left the whole set reading as muted
 * approximations: a brick that was meant to be red, a dusty blue that was meant to be royal.
 * Worse, `white` and `black` came out as `#f4f4f2` and `#141a16`, both tinted green because they
 * were derived from the theme's neutrals, when what was asked for was pure.
 *
 * These are saturated and span the full lightness range, because that is what a football crest
 * looks like. **Legibility is the mark's job, not the palette's** — `SquadCrestMark` backs the
 * emblem with a plate chosen from the crest's own primary, so pure white and pure black are both
 * safe without either being diluted. Solving it in the paint cost every colour its character;
 * solving it in the backing costs nothing.
 *
 * **White and black lead the list** — owner's call. They are the two most-wanted crest colours and
 * they were buried at the end.
 */
export const CREST_COLOUR = [
  "white",
  "black",
  "crimson",
  "royal",
  "gold",
  "forest",
  "sky",
  "orange",
  "violet",
  "teal",
  "rose",
  "navy",
  "slate",
] as const;
export type CrestColour = (typeof CREST_COLOUR)[number];

/** The hex each crest colour paints as. One source, so mobile and web cannot disagree. */
export const CREST_COLOUR_HEX: Record<CrestColour, string> = {
  white: "#ffffff",
  black: "#000000",
  crimson: "#e0102a",
  royal: "#1a56db",
  gold: "#f5b312",
  forest: "#0e9f4a",
  sky: "#17aee6",
  orange: "#f2650f",
  violet: "#7d2ae8",
  teal: "#04a99b",
  rose: "#ec3f86",
  navy: "#10205c",
  slate: "#64748b",
};

/**
 * The pair a crest starts on when somebody picks a shape before picking any colours.
 *
 * Named rather than indexed into `CREST_COLOUR`. The previous version read `CREST_COLOUR[0]` and
 * `CREST_COLOUR[3]`, which quietly made the default a function of the list's *order* — so
 * reordering the palette to put white and black first would have silently changed what every new
 * crest starts as. Two separate decisions deserve two separate declarations.
 */
export const CREST_DEFAULT = { primary: "crimson", secondary: "white" } as const satisfies {
  primary: CrestColour;
  secondary: CrestColour;
};

export const SQUAD_CREST = [
  "shield-stripes",
  "ball-round",
  "boots-crossed",
  "lion",
  "eagle",
  "flame",
  "shield-split",
  "crown",
  "bull",
  "bolt",
  "star",
  "wolf",
] as const;
export type SquadCrest = (typeof SQUAD_CREST)[number];

export const POSITION = ["gk", "def", "mid", "fwd"] as const;
export type Position = (typeof POSITION)[number];

export const RELIABILITY_BADGE = ["new", "always", "usually", "flaky"] as const;
export type ReliabilityBadge = (typeof RELIABILITY_BADGE)[number];

/** Squad authority. Ownership is singular; managers may maintain ordinary members. */
export const SQUAD_ROLE = ["owner", "manager", "member"] as const;
export type SquadRole = (typeof SQUAD_ROLE)[number];

/** Whether a squad may be discovered and joined without an invitation. */
export const SQUAD_VISIBILITY = ["public", "private"] as const;
export type SquadVisibility = (typeof SQUAD_VISIBILITY)[number];

/**
 * Who may see a person beyond the squads they share — `VISIBILITY_BRIEF.md`, stage 2.
 *
 * **A text enum rather than a boolean**, deliberately: the brief anticipates a third state
 * later (fully hidden versus squadmates-only), and widening an enum costs nothing where
 * flipping a boolean to a string is a migration and a contract break.
 *
 * **`public` is the default** — the owner's decision, and it is what every existing account
 * already behaves like, so the column defaults rather than backfills.
 */
export const PROFILE_VISIBILITY = ["public", "private"] as const;
export type ProfileVisibility = (typeof PROFILE_VISIBILITY)[number];

/** Rating bounds. Everyone starts at START_RATING; no seeding. */
export const MIN_RATING = 50;
export const MAX_RATING = 99;
export const START_RATING = 80;

/**
 * Below three, even an aggregate plus rater names can reveal individual scores by arithmetic.
 * Ratings are still stored below this threshold and become active once it is reached.
 */
export const MIN_RATERS_TO_APPLY = 3;

/** A contest needs three independent ballots before the app names an MVP. */
export const MIN_MVP_BALLOTS = 3;

export const RATING_WINDOW_MS = 16 * 60 * 60_000;

/** The most recent qualifying performances that contribute to a player's skill rating. */
export const RATING_WINDOW_MATCHES = 10;

/** Shrinks one match's influence as n / (n + RATER_SHRINK). */
export const RATER_SHRINK = 2;

/** The starting-rating prior is worth one average qualifying match. */
export const PRIOR_WEIGHT = 1;

/** Player-facing rating input bounds; keep scale conversion derived from this pair. */
export const STARS_MIN = 1;
export const STARS_MAX = 5;
/**
 * **The smallest step a rating may move — 0.05, owner-authorised 2026-08-25.**
 *
 * It was 0.1. The owner wants a typed `x.x` box on football's conventional ten-point scale as an
 * alternative to tapping stars, and insisted the two agree exactly: *"the same looking rating on
 * both surfaces must be applied the same in the backend."* Ten-scale halves to stars, so `8.7`
 * is `4.35★` — which 0.1 increments reject outright.
 *
 * `ratings.overall` was widened from `integer` in the same pass, because 0.05 gives 81 star
 * values and the 50–99 engine scale offered only 50 integer slots to hold them.
 */
export const STARS_STEP = 0.05;

/** Below this many completed matches a player's rating is provisional. */
export const PROVISIONAL_MATCHES = 3;

/** Check-in opens this long before kickoff and stays open until the match ends. */
export const CHECKIN_OPENS_MINUTES_BEFORE = 30;
