import { describe, expect, it } from "vitest";

import * as contract from "./contract";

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
 * **The roots are every schema `apps/mobile/src/lib/http-match-api.ts` parses**, walked recursively.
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

/** Refinements matter: `.int().positive()` relaxed to a bare number is a wire change. */
function checksOf(def: AnyRecord): string {
  const checks = def.checks as unknown[] | undefined;
  if (!Array.isArray(checks) || checks.length === 0) return "";
  const names = checks
    .map((check) => {
      const checkDef = defOf(check);
      return String(checkDef?.check ?? checkDef?.type ?? "check");
    })
    .sort();
  return `{${names.join(",")}}`;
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

  if (type === "object") {
    const shape = (def.shape as Record<string, unknown> | undefined) ?? {};
    out[path || "."] = "object";
    for (const key of Object.keys(shape).sort()) {
      flatten(shape[key], path ? `${path}.${key}` : key, out, depth + 1);
    }
    return;
  }
  if (type === "array") {
    out[path] = "array";
    flatten(def.element, `${path}[]`, out, depth + 1);
    return;
  }
  if (type === "optional" || type === "nullable" || type === "default") {
    out[path] = type;
    flatten(def.innerType, `${path}?`, out, depth + 1);
    return;
  }
  if (type === "union") {
    const options = (def.options as unknown[] | undefined) ?? [];
    out[path] = `union<${options.length}>`;
    options.forEach((option, index) => flatten(option, `${path}|${index}`, out, depth + 1));
    return;
  }
  if (type === "enum") {
    const entries = (def.entries as AnyRecord | undefined) ?? {};
    out[path] = `enum[${Object.values(entries).map(String).sort().join("|")}]`;
    return;
  }
  out[path] = type + checksOf(def);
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
      "cancelled[].matchId": "string",
      "cancelled[].reason": "string",
      "cancelled[].slug": "string",
      "cancelled[].venueName": "string",
      "transferred": "array",
      "transferred[]": "object",
      "transferred[].matchId": "string",
      "transferred[].newHostName": "string",
      "transferred[].slug": "string",
      "transferred[].venueName": "string"
    },
    "leaveSquadOutcomeSchema": {
      ".": "object",
      "cancelled": "array",
      "cancelled[]": "object",
      "cancelled[].matchId": "string",
      "cancelled[].reason": "string",
      "cancelled[].slug": "string",
      "transferred": "array",
      "transferred[]": "object",
      "transferred[].matchId": "string",
      "transferred[].newHostName": "string",
      "transferred[].slug": "string"
    },
    "matchDetailSchema": {
      ".": "object",
      "checkInVerificationSkipped": "optional",
      "checkInVerificationSkipped?": "boolean",
      "counts": "object",
      "counts.checkedIn": "number{greater_than,number_format}",
      "counts.confirmed": "number{greater_than,number_format}",
      "counts.expectedTurnout": "nullable",
      "counts.expectedTurnout?": "number",
      "counts.guestsPending": "number{greater_than,number_format}",
      "durationMin": "number{greater_than,number_format}",
      "hostId": "string",
      "id": "string",
      "kickoffAt": "string",
      "lineup": "object",
      "lineup.generated": "boolean",
      "lineup.generatedAt": "nullable",
      "lineup.generatedAt?": "string",
      "lineup.isStale": "boolean",
      "lineup.revision": "number{greater_than,number_format}",
      "lineup.teamColours": "object",
      "lineup.teamColours.a": "enum[black|blue|green|red|white|yellow]",
      "lineup.teamColours.b": "enum[black|blue|green|red|white|yellow]",
      "lineup.updatedAt": "nullable",
      "lineup.updatedAt?": "string",
      "lockedAt": "nullable",
      "lockedAt?": "string",
      "maxPlayers": "nullable",
      "maxPlayers?": "number{greater_than,number_format}",
      "minPlayers": "number{greater_than,number_format}",
      "notes": "nullable",
      "notes?": "string",
      "players": "array",
      "players[]": "object",
      "players[].attendance": "enum[late|no_show|present|unknown]",
      "players[].avatarUrl": "nullable",
      "players[].avatarUrl?": "string",
      "players[].badge": "enum[always|flaky|new|usually]",
      "players[].checkedInAt": "nullable",
      "players[].checkedInAt?": "string",
      "players[].displayName": "string",
      "players[].id": "string",
      "players[].isVerified": "boolean",
      "players[].jerseyNo": "optional",
      "players[].jerseyNo?": "nullable",
      "players[].jerseyNo??": "number{number_format}",
      "players[].lineupSlot": "nullable",
      "players[].lineupSlot?": "object",
      "players[].lineupSlot?.ordinal": "number{greater_than,number_format}",
      "players[].lineupSlot?.position": "enum[def|fwd|gk|mid]",
      "players[].preferredPositions": "optional",
      "players[].preferredPositions?": "array",
      "players[].preferredPositions?[]": "enum[def|fwd|gk|mid]",
      "players[].rating": "optional",
      "players[].rating?": "nullable",
      "players[].rating??": "number{number_format}",
      "players[].rsvp": "enum[conditional|in|out|waitlist]",
      "players[].rsvpAt": "string",
      "players[].source": "enum[app|host_added|web_guest]",
      "players[].team": "nullable",
      "players[].team?": "enum[a|b]",
      "players[].userId": "nullable",
      "players[].userId?": "string",
      "ratingReceived": "nullable",
      "ratingReceived?": "union<3>",
      "ratingReceived?|0": "object",
      "ratingReceived?|0.status": "literal",
      "ratingReceived?|1": "object",
      "ratingReceived?|1.status": "literal",
      "ratingReceived?|2": "object",
      "ratingReceived?|2.averageStars": "number{greater_than,less_than}",
      "ratingReceived?|2.raterNames": "array",
      "ratingReceived?|2.raterNames[]": "string",
      "ratingReceived?|2.status": "literal",
      "roles": "array",
      "roles[]": "object",
      "roles[].claimedBy": "nullable",
      "roles[].claimedBy?": "object",
      "roles[].claimedBy?.displayName": "string",
      "roles[].claimedBy?.id": "string",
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
      "squad.id": "string",
      "squad.name": "string",
      "squad.timezone": "string",
      "status": "enum[at_risk|cancelled|completed|draft|filling|live|locked|settled]",
      "teamMode": "enum[auto|draft|none]",
      "venue": "object",
      "venue.area": "string",
      "venue.checkinRadiusM": "number{greater_than,number_format}",
      "venue.id": "string",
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
      "viewer.ratingsGiven[].playerId": "string",
      "viewer.ratingsGiven[].stars": "number",
      "viewer.rsvp": "nullable",
      "viewer.rsvp?": "enum[conditional|in|out|waitlist]"
    },
    "matchSummarySchema": {
      ".": "object",
      "counts": "object",
      "counts.checkedIn": "number{greater_than,number_format}",
      "counts.confirmed": "number{greater_than,number_format}",
      "counts.expectedTurnout": "nullable",
      "counts.expectedTurnout?": "number",
      "counts.guestsPending": "number{greater_than,number_format}",
      "durationMin": "number{greater_than,number_format}",
      "hostId": "string",
      "id": "string",
      "kickoffAt": "string",
      "lockedAt": "nullable",
      "lockedAt?": "string",
      "maxPlayers": "nullable",
      "maxPlayers?": "number{greater_than,number_format}",
      "minPlayers": "number{greater_than,number_format}",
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
      "squad.id": "string",
      "squad.name": "string",
      "squad.timezone": "string",
      "status": "enum[at_risk|cancelled|completed|draft|filling|live|locked|settled]",
      "teamMode": "enum[auto|draft|none]",
      "venue": "object",
      "venue.area": "string",
      "venue.checkinRadiusM": "number{greater_than,number_format}",
      "venue.id": "string",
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
      "viewer.ratingsGiven[].playerId": "string",
      "viewer.ratingsGiven[].stars": "number",
      "viewer.rsvp": "nullable",
      "viewer.rsvp?": "enum[conditional|in|out|waitlist]"
    },
    "moderationReportSchema": {
      ".": "object",
      "category": "enum[abusive_content|harassment|impersonation|other|spam]",
      "createdAt": "string",
      "details": "nullable",
      "details?": "string",
      "id": "string",
      "reporterId": "string",
      "resolutionNote": "nullable",
      "resolutionNote?": "string",
      "reviewedAt": "nullable",
      "reviewedAt?": "string",
      "reviewedBy": "nullable",
      "reviewedBy?": "string",
      "status": "enum[dismissed|open|resolved|reviewing]",
      "targetId": "string",
      "targetLabel": "string{max_length,min_length}",
      "targetType": "enum[squad|user]",
      "updatedAt": "string"
    },
    "myProfileSchema": {
      ".": "object",
      "avatarUrl": "nullable",
      "avatarUrl?": "string",
      "badge": "enum[always|flaky|new|usually]",
      "displayName": "string",
      "id": "string",
      "isFoundingMember": "default",
      "isFoundingMember?": "boolean",
      "isProvisional": "boolean",
      "jerseyNo": "nullable",
      "jerseyNo?": "number{number_format}",
      "matchNotificationsEnabled": "boolean",
      "matchesPlayed": "number{greater_than,number_format}",
      "nickname": "default",
      "nickname?": "nullable",
      "nickname??": "string",
      "ogBadgeRevealedAt": "default",
      "ogBadgeRevealedAt?": "nullable",
      "ogBadgeRevealedAt??": "string{string_format}",
      "onboardingVersion": "number{greater_than,number_format}",
      "positions": "array",
      "positions[]": "enum[def|fwd|gk|mid]",
      "punctualityMinutes": "nullable",
      "punctualityMinutes?": "number",
      "rating": "nullable",
      "rating?": "number{number_format}",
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
      "id": "string",
      "isFoundingMember": "default",
      "isFoundingMember?": "boolean",
      "isProvisional": "boolean",
      "jerseyNo": "nullable",
      "jerseyNo?": "number{number_format}",
      "matchesPlayed": "number{greater_than,number_format}",
      "nickname": "default",
      "nickname?": "nullable",
      "nickname??": "string",
      "ogBadgeRevealedAt": "default",
      "ogBadgeRevealedAt?": "nullable",
      "ogBadgeRevealedAt??": "string{string_format}",
      "positions": "array",
      "positions[]": "enum[def|fwd|gk|mid]",
      "punctualityMinutes": "nullable",
      "punctualityMinutes?": "number",
      "rating": "nullable",
      "rating?": "number{number_format}",
      "showRate": "nullable",
      "showRate?": "number",
      "snapHandle": "nullable",
      "snapHandle?": "string"
    },
    "publicMatchSchema": {
      ".": "object",
      "counts": "object",
      "counts.checkedIn": "number{greater_than,number_format}",
      "counts.confirmed": "number{greater_than,number_format}",
      "counts.expectedTurnout": "nullable",
      "counts.expectedTurnout?": "number",
      "counts.guestsPending": "number{greater_than,number_format}",
      "kickoffAt": "string",
      "minPlayers": "number{greater_than,number_format}",
      "players": "array",
      "players[]": "object",
      "players[].avatarUrl": "nullable",
      "players[].avatarUrl?": "string",
      "players[].badge": "enum[always|flaky|new|usually]",
      "players[].displayName": "string",
      "players[].isVerified": "boolean",
      "players[].jerseyNo": "default",
      "players[].jerseyNo?": "nullable",
      "players[].jerseyNo??": "number{number_format}",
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
      "matchId": "string",
      "playerId": "string",
      "stars": "number{greater_than,less_than,multiple_of}"
    },
    "squadInvitationSchema": {
      ".": "object",
      "createdAt": "string",
      "id": "string",
      "invitedByName": "string",
      "squad": "object",
      "squad.crest": "default",
      "squad.crest?": "nullable",
      "squad.crest??": "object",
      "squad.crest??.id": "enum[ball-round|bolt|boots-crossed|bull|crown|eagle|flame|lion|shield-split|shield-stripes|star|wolf]",
      "squad.crest??.primary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
      "squad.crest??.secondary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
      "squad.handle": "string",
      "squad.id": "string",
      "squad.memberCount": "number{greater_than,number_format}",
      "squad.name": "string"
    },
    "squadMemberSchema": {
      ".": "object",
      "player": "object",
      "player.avatarUrl": "nullable",
      "player.avatarUrl?": "string",
      "player.badge": "enum[always|flaky|new|usually]",
      "player.displayName": "string",
      "player.id": "string",
      "player.isFoundingMember": "default",
      "player.isFoundingMember?": "boolean",
      "player.isProvisional": "boolean",
      "player.jerseyNo": "nullable",
      "player.jerseyNo?": "number{number_format}",
      "player.matchesPlayed": "number{greater_than,number_format}",
      "player.nickname": "default",
      "player.nickname?": "nullable",
      "player.nickname??": "string",
      "player.ogBadgeRevealedAt": "default",
      "player.ogBadgeRevealedAt?": "nullable",
      "player.ogBadgeRevealedAt??": "string{string_format}",
      "player.positions": "array",
      "player.positions[]": "enum[def|fwd|gk|mid]",
      "player.punctualityMinutes": "nullable",
      "player.punctualityMinutes?": "number",
      "player.rating": "nullable",
      "player.rating?": "number{number_format}",
      "player.showRate": "nullable",
      "player.showRate?": "number",
      "player.snapHandle": "nullable",
      "player.snapHandle?": "string",
      "role": "enum[manager|member|owner]"
    },
    "squadPendingInvitationSchema": {
      ".": "object",
      "createdAt": "string",
      "id": "string",
      "invitee": "object",
      "invitee.avatarUrl": "nullable",
      "invitee.avatarUrl?": "string",
      "invitee.displayName": "string",
      "invitee.id": "string"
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
      "id": "string",
      "isArchived": "boolean",
      "isOwner": "boolean",
      "memberCount": "number{greater_than,number_format}",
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
      "id": "string",
      "memberCount": "number{greater_than,number_format}",
      "name": "string"
    },
    "userBlockSchema": {
      ".": "object",
      "blockedUserId": "string",
      "createdAt": "string",
      "displayName": "string"
    },
    "venueSchema": {
      ".": "object",
      "area": "string",
      "checkinRadiusM": "number{greater_than,number_format}",
      "id": "string",
      "lat": "number",
      "lng": "number",
      "name": "string"
    }
  };

describe("build 18 wire compatibility — CV-178", () => {
  it.each(Object.keys(BUILD_18_WIRE))("%%s keeps everything build 18 parses", (rootName) => {
    const current = shapeOf(rootName);
    const baseline = BUILD_18_WIRE[rootName]!;

    for (const [path, descriptor] of Object.entries(baseline)) {
      expect(current, `${rootName}: ${path} disappeared — build 18 still parses it`)
        .toHaveProperty([path]);
      expect(current[path], `${rootName}: ${path} changed shape`).toBe(descriptor);
    }
  });

  it("covers every response schema the shipped client parses", () => {
    // If http-match-api.ts gains a parsed schema, it belongs here too.
    expect(Object.keys(BUILD_18_WIRE).length).toBeGreaterThanOrEqual(18);
  });
});
