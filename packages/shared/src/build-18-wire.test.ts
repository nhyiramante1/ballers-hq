import { describe, expect, it } from "vitest";

import * as contract from "./contract";
import { matchPlayerSchema, teamColoursSchema, TEAM_COLOUR } from "./contract";
import { ATTENDANCE, PLAYER_SOURCE, POSITION, RELIABILITY_BADGE, RSVP, TEAM } from "./types";

/**
 * **The wire a shipped binary already depends on — CV-178.**
 *
 * Build 18 is frozen in App Review, talks to whatever `main` deployed seconds ago, and validates
 * every response with `safeParse`. **A server change cannot be undone by rebuilding the app.**
 *
 * **The asymmetry this encodes:**
 *
 * - **Adding a field is safe.** No schema in `contract.ts` uses `.strict()`, so an old client
 *   strips keys it does not know. The baseline is a *subset* check: new paths are welcome.
 * - **Widening an enum is not.** `z.enum` rejects unknown values, and `matchSummarySchema` carries
 *   both `status` and `teamMode`, so one unparseable row fails the whole `z.array(...)` — a broken
 *   list, not a missing row. Enum members live inside the descriptor, so widening one changes an
 *   existing path and fails.
 *
 * **Removing or retyping a field fails for the same reason.**
 *
 * **The roots are every shared contract schema `http-match-api.ts` parses**, walked recursively.
 * Its file-local `{ ok: boolean }` acknowledgement remains outside this shared-contract guard.
 * The first version of this file checked eleven hand-picked roots one level deep, and Codex OG
 * proved that reported *safe* while `myProfileSchema.matchNotificationsEnabled` and
 * `matchSummarySchema.viewer.isHost` were removed. **A guard with blind spots is worse than none**,
 * because it is trusted.
 *
 * **This file is temporary — delete it when build 18 is superseded.** A guard that outlives its
 * reason becomes a tax.
 */

type AnyRecord = Record<string, unknown>;

function defOf(schema: unknown): AnyRecord | undefined {
  const node = schema as AnyRecord | undefined;
  const direct = node?.def as AnyRecord | undefined;
  if (direct) return direct;
  const internal = node?._zod as AnyRecord | undefined;
  return internal?.def as AnyRecord | undefined;
}

/**
 * **Values, not just kinds.** Codex OG proved that recording only a check's *kind* lets `.max(5)`
 * become `.max(6)` unnoticed — and build 18 still validates the response against the older bound.
 * Every serialisable parameter goes in; a `.refine()` predicate becomes `fn`, so removing one still
 * changes the descriptor even though its body cannot be compared.
 */
function serialise(value: unknown): string {
  if (typeof value === "function") return "fn";
  if (value === undefined) return "undef";
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return "unserialisable";
  }
}

function checksOf(def: AnyRecord): string {
  const checks = def.checks as unknown[] | undefined;
  if (!Array.isArray(checks) || checks.length === 0) return "";
  const each = checks
    .map((check) => {
      const checkDef = defOf(check) ?? (check as AnyRecord);
      return Object.entries(checkDef)
        .filter(([key]) => key !== "error")
        .map(([key, value]) => `${key}=${serialise(value)}`)
        .sort()
        .join(",");
    })
    .sort();
  return `{${each.join(";")}}`;
}

/** Stable direct leaf metadata. Regex source is deliberately excluded: formatting is not wire. */
function leafMetadataOf(def: AnyRecord): string {
  const keys = ["format", "offset", "local", "precision", "version"] as const;
  const entries = keys
    .filter((key) => Object.hasOwn(def, key) && def[key] !== undefined)
    .map((key) => `${key}=${serialise(def[key])}`);
  return entries.length === 0 ? "" : `<${entries.join(",")}>`;
}

/** Flattens a schema into `path -> descriptor`, so a nested change is a changed path. */
function flatten(schema: unknown, path: string, out: Record<string, string>, depth: number): void {
  if (depth > 8) {
    out[path] = "DEPTH";
    return;
  }
  const def = defOf(schema);
  if (!def) {
    out[path] = "unknown";
    return;
  }
  const type = String(def.type ?? "unknown");
  const suffix = checksOf(def);

  if (type === "object") {
    const shape = (def.shape as Record<string, unknown> | undefined) ?? {};
    out[path || "."] = "object" + suffix;
    for (const key of Object.keys(shape).sort()) {
      flatten(shape[key], path ? `${path}.${key}` : key, out, depth + 1);
    }
    return;
  }
  if (type === "array") {
    out[path] = "array" + suffix;
    flatten(def.element, `${path}[]`, out, depth + 1);
    return;
  }
  if (type === "optional" || type === "nullable" || type === "default") {
    out[path] = type + suffix;
    flatten(def.innerType, `${path}?`, out, depth + 1);
    return;
  }
  if (type === "union") {
    // Branches are keyed by content, not by declaration order: reordering a union changes no
    // accepted payload, and a guard that fails on it is rejecting safe source edits.
    const options = (def.options as unknown[] | undefined) ?? [];
    out[path] = `union<${options.length}>` + suffix;
    const discriminator = def.discriminator === undefined ? "" : String(def.discriminator);
    const branches = options.map((option) => {
      const sub: Record<string, string> = {};
      flatten(option, "", sub, depth + 1);
      const discriminated = discriminator ? sub[discriminator] : undefined;
      const key = discriminated ?? JSON.stringify(Object.entries(sub).sort());
      return { key, sub };
    });
    branches.sort((left, right) => left.key.localeCompare(right.key));
    for (const { key, sub } of branches) {
      for (const [subPath, descriptor] of Object.entries(sub)) {
        out[`${path}|${key}${subPath === "." ? "" : `.${subPath}`}`] = descriptor;
      }
    }
    return;
  }
  if (type === "enum") {
    const entries = (def.entries as AnyRecord | undefined) ?? {};
    out[path] = `enum[${Object.values(entries).map(String).sort().join("|")}]` + suffix;
    return;
  }
  if (type === "literal") {
    out[path] = `literal${serialise(def.values ?? def.value)}` + suffix;
    return;
  }
  out[path] = type + leafMetadataOf(def) + suffix;
}


function shapeOf(rootName: string): Record<string, string> {
  const schema = (contract as unknown as AnyRecord)[rootName];
  if (!schema) throw new Error(`${rootName} is no longer exported — build 18 still parses it`);
  const out: Record<string, string> = {};
  flatten(schema, "", out, 0);
  return out;
}

/**
 * Captured from `main` on 2026-09-09. Codex OG verified `contract.ts` and `types.ts` are
 * byte-unchanged since build 18's `df5bce1`, so this is build 18's wire and not merely today's.
 */
const BUILD_18_WIRE: Record<string, Record<string, string>> = {
  "apiErrorSchema": {
    ".": "object",
    "details": "optional",
    "details?": "unknown",
    "error": "enum[already_checked_in|checkin_location_inaccurate|forbidden|internal_error|lineup_conflict|match_cancelled|match_full|not_a_squad_member|not_found|outside_checkin_radius|outside_checkin_window|rate_limited|role_already_claimed|rsvp_closed|squad_archived|squad_not_found|unauthorized|validation_failed]",
    "message": "string"
  },
  "deleteAccountOutcomeSchema": {
    ".": "object",
    "cancelled": "array",
    "cancelled[]": "object",
    "cancelled[].matchId": "string<format=\"uuid\">",
    "cancelled[].reason": "string",
    "cancelled[].slug": "string",
    "cancelled[].venueName": "string",
    "transferred": "array",
    "transferred[]": "object",
    "transferred[].matchId": "string<format=\"uuid\">",
    "transferred[].newHostName": "string",
    "transferred[].slug": "string",
    "transferred[].venueName": "string"
  },
  "leaveSquadOutcomeSchema": {
    ".": "object",
    "cancelled": "array",
    "cancelled[]": "object",
    "cancelled[].matchId": "string<format=\"uuid\">",
    "cancelled[].reason": "string",
    "cancelled[].slug": "string",
    "transferred": "array",
    "transferred[]": "object",
    "transferred[].matchId": "string<format=\"uuid\">",
    "transferred[].newHostName": "string",
    "transferred[].slug": "string"
  },
  "matchDetailSchema": {
    ".": "object",
    "checkInVerificationSkipped": "optional",
    "checkInVerificationSkipped?": "boolean",
    "counts": "object",
    "counts.checkedIn": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "counts.confirmed": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "counts.expectedTurnout": "nullable",
    "counts.expectedTurnout?": "number",
    "counts.guestsPending": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "durationMin": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "hostId": "string<format=\"uuid\">",
    "id": "string<format=\"uuid\">",
    "kickoffAt": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "lineup": "object",
    "lineup.generated": "boolean",
    "lineup.generatedAt": "nullable",
    "lineup.generatedAt?": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "lineup.isStale": "boolean",
    "lineup.revision": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "lineup.teamColours": "object{check=\"custom\",fn=fn,type=\"custom\"}",
    "lineup.teamColours.a": "enum[black|blue|green|red|white|yellow]",
    "lineup.teamColours.b": "enum[black|blue|green|red|white|yellow]",
    "lineup.updatedAt": "nullable",
    "lineup.updatedAt?": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "lockedAt": "nullable",
    "lockedAt?": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "maxPlayers": "nullable",
    "maxPlayers?": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "minPlayers": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "notes": "nullable",
    "notes?": "string",
    "players": "array",
    "players[]": "object{check=\"custom\",fn=fn,type=\"custom\"}",
    "players[].attendance": "enum[late|no_show|present|unknown]",
    "players[].avatarUrl": "nullable",
    "players[].avatarUrl?": "string",
    "players[].badge": "enum[always|flaky|new|usually]",
    "players[].checkedInAt": "nullable",
    "players[].checkedInAt?": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "players[].displayName": "string",
    "players[].id": "string<format=\"uuid\">",
    "players[].isVerified": "boolean",
    "players[].jerseyNo": "optional",
    "players[].jerseyNo?": "nullable",
    "players[].jerseyNo??": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\"}",
    "players[].lineupSlot": "nullable",
    "players[].lineupSlot?": "object",
    "players[].lineupSlot?.ordinal": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "players[].lineupSlot?.position": "enum[def|fwd|gk|mid]",
    "players[].preferredPositions": "optional",
    "players[].preferredPositions?": "array{check=\"max_length\",maximum=2,when=fn}",
    "players[].preferredPositions?[]": "enum[def|fwd|gk|mid]",
    "players[].rating": "optional",
    "players[].rating?": "nullable",
    "players[].rating??": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\"}",
    "players[].rsvp": "enum[conditional|in|out|waitlist]",
    "players[].rsvpAt": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "players[].source": "enum[app|host_added|web_guest]",
    "players[].team": "nullable",
    "players[].team?": "enum[a|b]",
    "players[].userId": "nullable",
    "players[].userId?": "string<format=\"uuid\">",
    "ratingReceived": "nullable",
    "ratingReceived?": "union<3>",
    "ratingReceived?|literal[\"not_enough\"]": "object",
    "ratingReceived?|literal[\"not_enough\"].status": "literal[\"not_enough\"]",
    "ratingReceived?|literal[\"pending\"]": "object",
    "ratingReceived?|literal[\"pending\"].status": "literal[\"pending\"]",
    "ratingReceived?|literal[\"revealed\"]": "object",
    "ratingReceived?|literal[\"revealed\"].averageStars": "number{check=\"greater_than\",inclusive=true,value=1;check=\"less_than\",inclusive=true,value=5}",
    "ratingReceived?|literal[\"revealed\"].raterNames": "array{check=\"min_length\",minimum=3,when=fn}",
    "ratingReceived?|literal[\"revealed\"].raterNames[]": "string",
    "ratingReceived?|literal[\"revealed\"].status": "literal[\"revealed\"]",
    "roles": "array",
    "roles[]": "object",
    "roles[].claimedBy": "nullable",
    "roles[].claimedBy?": "object",
    "roles[].claimedBy?.displayName": "string",
    "roles[].claimedBy?.id": "string<format=\"uuid\">",
    "roles[].isRequired": "boolean",
    "roles[].kind": "enum[ball|bibs|cones|keeper|pump]",
    "slug": "string",
    "squad": "object",
    "squad.crest": "default",
    "squad.crest?": "nullable",
    "squad.crest??": "object",
    "squad.crest??.id": "enum[ball-round|bolt|boots-crossed|bull|crown|eagle|flame|lion|shield-split|shield-stripes|star|wolf]",
    "squad.crest??.primary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
    "squad.crest??.secondary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
    "squad.id": "string<format=\"uuid\">",
    "squad.name": "string",
    "squad.timezone": "string",
    "status": "enum[at_risk|cancelled|completed|draft|filling|live|locked|settled]",
    "teamMode": "enum[auto|draft|none]",
    "venue": "object",
    "venue.area": "string",
    "venue.checkinRadiusM": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "venue.id": "string<format=\"uuid\">",
    "venue.lat": "number",
    "venue.lng": "number",
    "venue.name": "string",
    "viewer": "object",
    "viewer.attendance": "enum[late|no_show|present|unknown]",
    "viewer.canCheckIn": "boolean",
    "viewer.canEditLineup": "optional",
    "viewer.canEditLineup?": "boolean",
    "viewer.canRate": "boolean",
    "viewer.hasCheckedIn": "boolean",
    "viewer.hasRatedTeammates": "optional",
    "viewer.hasRatedTeammates?": "boolean",
    "viewer.isHost": "boolean",
    "viewer.ratingsGiven": "array",
    "viewer.ratingsGiven[]": "object",
    "viewer.ratingsGiven[].playerId": "string<format=\"uuid\">",
    "viewer.ratingsGiven[].stars": "number",
    "viewer.rsvp": "nullable",
    "viewer.rsvp?": "enum[conditional|in|out|waitlist]"
  },
  "matchSummarySchema": {
    ".": "object",
    "counts": "object",
    "counts.checkedIn": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "counts.confirmed": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "counts.expectedTurnout": "nullable",
    "counts.expectedTurnout?": "number",
    "counts.guestsPending": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "durationMin": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "hostId": "string<format=\"uuid\">",
    "id": "string<format=\"uuid\">",
    "kickoffAt": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "lockedAt": "nullable",
    "lockedAt?": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "maxPlayers": "nullable",
    "maxPlayers?": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "minPlayers": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "notes": "nullable",
    "notes?": "string",
    "slug": "string",
    "squad": "object",
    "squad.crest": "default",
    "squad.crest?": "nullable",
    "squad.crest??": "object",
    "squad.crest??.id": "enum[ball-round|bolt|boots-crossed|bull|crown|eagle|flame|lion|shield-split|shield-stripes|star|wolf]",
    "squad.crest??.primary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
    "squad.crest??.secondary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
    "squad.id": "string<format=\"uuid\">",
    "squad.name": "string",
    "squad.timezone": "string",
    "status": "enum[at_risk|cancelled|completed|draft|filling|live|locked|settled]",
    "teamMode": "enum[auto|draft|none]",
    "venue": "object",
    "venue.area": "string",
    "venue.checkinRadiusM": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "venue.id": "string<format=\"uuid\">",
    "venue.lat": "number",
    "venue.lng": "number",
    "venue.name": "string",
    "viewer": "object",
    "viewer.attendance": "enum[late|no_show|present|unknown]",
    "viewer.canCheckIn": "boolean",
    "viewer.canEditLineup": "optional",
    "viewer.canEditLineup?": "boolean",
    "viewer.canRate": "boolean",
    "viewer.hasCheckedIn": "boolean",
    "viewer.hasRatedTeammates": "optional",
    "viewer.hasRatedTeammates?": "boolean",
    "viewer.isHost": "boolean",
    "viewer.ratingsGiven": "array",
    "viewer.ratingsGiven[]": "object",
    "viewer.ratingsGiven[].playerId": "string<format=\"uuid\">",
    "viewer.ratingsGiven[].stars": "number",
    "viewer.rsvp": "nullable",
    "viewer.rsvp?": "enum[conditional|in|out|waitlist]"
  },
  "moderationReportSchema": {
    ".": "object",
    "category": "enum[abusive_content|harassment|impersonation|other|spam]",
    "createdAt": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "details": "nullable",
    "details?": "string",
    "id": "string<format=\"uuid\">",
    "reporterId": "string<format=\"uuid\">",
    "resolutionNote": "nullable",
    "resolutionNote?": "string",
    "reviewedAt": "nullable",
    "reviewedAt?": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "reviewedBy": "nullable",
    "reviewedBy?": "string<format=\"uuid\">",
    "status": "enum[dismissed|open|resolved|reviewing]",
    "targetId": "string<format=\"uuid\">",
    "targetLabel": "string{check=\"max_length\",maximum=120,when=fn;check=\"min_length\",minimum=1,when=fn}",
    "targetType": "enum[squad|user]",
    "updatedAt": "string<format=\"datetime\",offset=false,local=false,precision=null>"
  },
  "myProfileSchema": {
    ".": "object",
    "avatarUrl": "nullable",
    "avatarUrl?": "string",
    "badge": "enum[always|flaky|new|usually]",
    "displayName": "string",
    "id": "string<format=\"uuid\">",
    "isFoundingMember": "default",
    "isFoundingMember?": "boolean",
    "isProvisional": "boolean",
    "jerseyNo": "nullable",
    "jerseyNo?": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\"}",
    "matchNotificationsEnabled": "boolean",
    "matchesPlayed": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "nickname": "default",
    "nickname?": "nullable",
    "nickname??": "string",
    "ogBadgeRevealedAt": "default",
    "ogBadgeRevealedAt?": "nullable",
    "ogBadgeRevealedAt??": "string{check=\"string_format\",format=\"datetime\",local=false,offset=false,pattern={},precision=null,type=\"string\"}",
    "onboardingVersion": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "positions": "array",
    "positions[]": "enum[def|fwd|gk|mid]",
    "punctualityMinutes": "nullable",
    "punctualityMinutes?": "number",
    "rating": "nullable",
    "rating?": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\"}",
    "showRate": "nullable",
    "showRate?": "number",
    "snapHandle": "nullable",
    "snapHandle?": "string",
    "visibility": "enum[private|public]"
  },
  "playerSummarySchema": {
    ".": "object",
    "avatarUrl": "nullable",
    "avatarUrl?": "string",
    "badge": "enum[always|flaky|new|usually]",
    "displayName": "string",
    "id": "string<format=\"uuid\">",
    "isFoundingMember": "default",
    "isFoundingMember?": "boolean",
    "isProvisional": "boolean",
    "jerseyNo": "nullable",
    "jerseyNo?": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\"}",
    "matchesPlayed": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "nickname": "default",
    "nickname?": "nullable",
    "nickname??": "string",
    "ogBadgeRevealedAt": "default",
    "ogBadgeRevealedAt?": "nullable",
    "ogBadgeRevealedAt??": "string{check=\"string_format\",format=\"datetime\",local=false,offset=false,pattern={},precision=null,type=\"string\"}",
    "positions": "array",
    "positions[]": "enum[def|fwd|gk|mid]",
    "punctualityMinutes": "nullable",
    "punctualityMinutes?": "number",
    "rating": "nullable",
    "rating?": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\"}",
    "showRate": "nullable",
    "showRate?": "number",
    "snapHandle": "nullable",
    "snapHandle?": "string"
  },
  "publicMatchSchema": {
    ".": "object",
    "counts": "object",
    "counts.checkedIn": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "counts.confirmed": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "counts.expectedTurnout": "nullable",
    "counts.expectedTurnout?": "number",
    "counts.guestsPending": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "kickoffAt": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "minPlayers": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "players": "array",
    "players[]": "object",
    "players[].avatarUrl": "nullable",
    "players[].avatarUrl?": "string",
    "players[].badge": "enum[always|flaky|new|usually]",
    "players[].displayName": "string",
    "players[].isVerified": "boolean",
    "players[].jerseyNo": "default",
    "players[].jerseyNo?": "nullable",
    "players[].jerseyNo??": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\"}",
    "players[].preferredPosition": "default",
    "players[].preferredPosition?": "nullable",
    "players[].preferredPosition??": "enum[def|fwd|gk|mid]",
    "players[].snapHandle": "default",
    "players[].snapHandle?": "nullable",
    "players[].snapHandle??": "string",
    "roles": "array",
    "roles[]": "object",
    "roles[].claimedByName": "nullable",
    "roles[].claimedByName?": "string",
    "roles[].isRequired": "boolean",
    "roles[].kind": "enum[ball|bibs|cones|keeper|pump]",
    "slug": "string",
    "status": "enum[at_risk|cancelled|completed|draft|filling|live|locked|settled]",
    "timezone": "string",
    "venueArea": "string",
    "venueName": "string"
  },
  "pushTokenRegistrationSchema": {
    ".": "object",
    "lastSeenAt": "string",
    "platform": "enum[android|ios]",
    "token": "string"
  },
  "ratingSubmissionSchema": {
    ".": "object",
    "matchId": "string<format=\"uuid\">",
    "playerId": "string<format=\"uuid\">",
    "stars": "number{check=\"greater_than\",inclusive=true,value=1;check=\"less_than\",inclusive=true,value=5;check=\"multiple_of\",value=0.05}"
  },
  "squadInvitationSchema": {
    ".": "object",
    "createdAt": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "id": "string<format=\"uuid\">",
    "invitedByName": "string",
    "squad": "object",
    "squad.crest": "default",
    "squad.crest?": "nullable",
    "squad.crest??": "object",
    "squad.crest??.id": "enum[ball-round|bolt|boots-crossed|bull|crown|eagle|flame|lion|shield-split|shield-stripes|star|wolf]",
    "squad.crest??.primary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
    "squad.crest??.secondary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
    "squad.handle": "string",
    "squad.id": "string<format=\"uuid\">",
    "squad.memberCount": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "squad.name": "string"
  },
  "squadMemberSchema": {
    ".": "object",
    "player": "object",
    "player.avatarUrl": "nullable",
    "player.avatarUrl?": "string",
    "player.badge": "enum[always|flaky|new|usually]",
    "player.displayName": "string",
    "player.id": "string<format=\"uuid\">",
    "player.isFoundingMember": "default",
    "player.isFoundingMember?": "boolean",
    "player.isProvisional": "boolean",
    "player.jerseyNo": "nullable",
    "player.jerseyNo?": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\"}",
    "player.matchesPlayed": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "player.nickname": "default",
    "player.nickname?": "nullable",
    "player.nickname??": "string",
    "player.ogBadgeRevealedAt": "default",
    "player.ogBadgeRevealedAt?": "nullable",
    "player.ogBadgeRevealedAt??": "string{check=\"string_format\",format=\"datetime\",local=false,offset=false,pattern={},precision=null,type=\"string\"}",
    "player.positions": "array",
    "player.positions[]": "enum[def|fwd|gk|mid]",
    "player.punctualityMinutes": "nullable",
    "player.punctualityMinutes?": "number",
    "player.rating": "nullable",
    "player.rating?": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\"}",
    "player.showRate": "nullable",
    "player.showRate?": "number",
    "player.snapHandle": "nullable",
    "player.snapHandle?": "string",
    "role": "enum[manager|member|owner]"
  },
  "squadPendingInvitationSchema": {
    ".": "object",
    "createdAt": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "id": "string<format=\"uuid\">",
    "invitee": "object",
    "invitee.avatarUrl": "nullable",
    "invitee.avatarUrl?": "string",
    "invitee.displayName": "string",
    "invitee.id": "string<format=\"uuid\">"
  },
  "squadSchema": {
    ".": "object",
    "crest": "default",
    "crest?": "nullable",
    "crest??": "object",
    "crest??.id": "enum[ball-round|bolt|boots-crossed|bull|crown|eagle|flame|lion|shield-split|shield-stripes|star|wolf]",
    "crest??.primary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
    "crest??.secondary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
    "handle": "string",
    "id": "string<format=\"uuid\">",
    "isArchived": "boolean",
    "isOwner": "boolean",
    "memberCount": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "name": "string",
    "timezone": "string",
    "viewerRole": "enum[manager|member|owner]",
    "visibility": "enum[private|public]"
  },
  "squadSearchResultSchema": {
    ".": "object",
    "crest": "default",
    "crest?": "nullable",
    "crest??": "object",
    "crest??.id": "enum[ball-round|bolt|boots-crossed|bull|crown|eagle|flame|lion|shield-split|shield-stripes|star|wolf]",
    "crest??.primary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
    "crest??.secondary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
    "handle": "string",
    "id": "string<format=\"uuid\">",
    "memberCount": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=true,value=0}",
    "name": "string"
  },
  "userBlockSchema": {
    ".": "object",
    "blockedUserId": "string<format=\"uuid\">",
    "createdAt": "string<format=\"datetime\",offset=false,local=false,precision=null>",
    "displayName": "string"
  },
  "venueSchema": {
    ".": "object",
    "area": "string",
    "checkinRadiusM": "number{abort=false,check=\"number_format\",format=\"safeint\",type=\"number\";check=\"greater_than\",inclusive=false,value=0}",
    "id": "string<format=\"uuid\">",
    "lat": "number",
    "lng": "number",
    "name": "string"
  }
};

describe("build 18 wire compatibility — CV-178", () => {
  it.each(Object.keys(BUILD_18_WIRE))("%s keeps everything build 18 parses", (rootName) => {
    const current = shapeOf(rootName);
    const baseline = BUILD_18_WIRE[rootName]!;

    for (const [path, descriptor] of Object.entries(baseline)) {
      expect(current, `${rootName}: ${path} disappeared — build 18 still parses it`)
        .toHaveProperty([path]);
      expect(current[path], `${rootName}: ${path} changed shape`).toBe(descriptor);
    }
  });

  it("keeps the complete 18-schema shared response baseline", () => {
    // This is build 18's frozen root set. Schemas added for later clients do not belong here.
    expect(Object.keys(BUILD_18_WIRE)).toHaveLength(18);
  });
});
/**
 * **A descriptor can see that a `.refine()` exists; it cannot see what the predicate accepts.**
 * Codex OG proved that replacing the team-colour rule with `() => true` left the structural guard
 * green — and build 18 rejects equal colours, so a server that starts returning them breaks the
 * shipped parser. The colour witness covers its finite partition completely. The match-player
 * witness covers every finite team/position-presence combination while sampling the unbounded
 * positive ordinal domain.
 *
 * Only two custom refinements are reachable from a response build 18 parses. The third, on
 * `updateProfileInput`, is a request and never crosses back.
 */
describe("build 18 refinement partitions — CV-178", () => {
  it("teamColours preserves the complete finite colour partition", () => {
    for (const a of TEAM_COLOUR) {
      for (const b of TEAM_COLOUR) {
        expect(teamColoursSchema.safeParse({ a, b }).success, `${a}/${b}`).toBe(a !== b);
      }
    }
  });

  const UUID = "00000000-0000-4000-8000-000000000000";
  const WHEN = "2026-09-09T12:00:00.000Z";
  const basePlayer = {
    id: UUID,
    userId: UUID,
    displayName: "Fixture",
    avatarUrl: null,
    rsvp: RSVP[0],
    rsvpAt: WHEN,
    source: PLAYER_SOURCE[0],
    isVerified: true,
    checkedInAt: null,
    attendance: ATTENDANCE[0],
    team: null as string | null,
    lineupSlot: null as { position: string; ordinal: number } | null,
    badge: RELIABILITY_BADGE[0],
  };

  it(
    "matchPlayer preserves every team/position presence partition (ordinal sampled, not covered)",
    () => {
      const teamStates = [null, ...TEAM] as const;
      const lineupStates = [
        null,
        ...POSITION.map((position) => ({ position, ordinal: 1 })),
      ] as const;

      for (const team of teamStates) {
        for (const lineupSlot of lineupStates) {
          const expected = (team === null) === (lineupSlot === null);
          const lineupLabel =
            lineupSlot === null ? "null" : `${lineupSlot.position}#${lineupSlot.ordinal}`;
          expect(
            matchPlayerSchema.safeParse({ ...basePlayer, team, lineupSlot }).success,
            `team=${team ?? "null"}, lineup=${lineupLabel}`,
          ).toBe(expected);
        }
      }
    },
  );
});
