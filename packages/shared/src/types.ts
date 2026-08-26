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
 * **The colours a squad may paint its crest in — 2026-08-26.**
 *
 * **A curated set, not a colour picker,** for the same reason `TEAM_COLOUR` is six values rather
 * than a wheel: every one of these is checked to stay legible against *both* theme backgrounds
 * (`#0f1612` and `#eaf0ed`), so no combination can produce a crest that vanishes on somebody's
 * phone. A free hex field cannot promise that, and the person picking would not find out until
 * another member with the other theme could not see their squad.
 *
 * The gold is darker than the app's own `warning` amber for exactly that reason — `#f9b64f` scores
 * 1.87 against the light background, which is not a colour, it is an absence.
 *
 * **White and black are the exception, added on the owner's call 2026-08-26**, and they break the
 * rule above knowingly. Each fails contrast against one theme, so a crest using *only* white or
 * only black would vanish for half the squad. They are here because black-and-white is one of
 * football's defining kit traditions and a palette without it reads as incomplete — and because a
 * crest always carries two colours, so the pairing is what has to work, not each colour alone. The
 * picker draws the live result for exactly this reason: it is the thing that makes an unwise pair
 * visible before it is saved rather than after.
 */
export const CREST_COLOUR = [
  "crimson",
  "royal",
  "forest",
  "navy",
  "sky",
  "violet",
  "orange",
  "teal",
  "rose",
  "slate",
  "gold",
  "white",
  "black",
] as const;
export type CrestColour = (typeof CREST_COLOUR)[number];

/** The hex each crest colour paints as. One source, so mobile and web cannot disagree. */
export const CREST_COLOUR_HEX: Record<CrestColour, string> = {
  crimson: "#c62b3f",
  royal: "#2f6fd0",
  forest: "#2e8b52",
  navy: "#3a4d80",
  sky: "#47a8d8",
  violet: "#7a4fb5",
  orange: "#e2662a",
  teal: "#2aa198",
  rose: "#d95f8a",
  slate: "#6b7a8f",
  gold: "#a8791a",
  white: "#f4f4f2",
  black: "#141a16",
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
