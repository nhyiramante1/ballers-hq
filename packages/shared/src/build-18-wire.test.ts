import { describe, expect, it } from "vitest";

import * as contract from "./contract";
import { MATCH_STATUS, POSITION, RSVP, SQUAD_ROLE, TEAM_MODE } from "./types";

/**
 * **The wire a shipped binary already depends on — CV-178.**
 *
 * Build 18 is in App Review. It is frozen, it talks to whatever `main` deployed seconds ago, and it
 * validates every response with `safeParse`. **A server change cannot be undone by rebuilding the
 * app**, so the wire is the one thing that must not move until build 19 replaces it.
 *
 * **The asymmetry this file exists to encode:**
 *
 * - **Adding a field is safe.** No schema in `contract.ts` uses `.strict()`, so an old client
 *   silently strips keys it does not know. The baseline is therefore a *subset* check.
 * - **Adding an enum member is not safe.** `z.enum` rejects an unknown value, and because
 *   `matchSummarySchema` carries both `status` and `teamMode`, one unparseable row fails the whole
 *   `z.array(...)` — a broken list, not a missing row. Enums are therefore an *exact* check.
 *
 * **Removing or retyping a field is likewise unsafe**, which the subset check catches.
 *
 * **This file is temporary.** It comes out when build 18 is superseded — see the removal note at the
 * bottom. Until then a red test here means: *this change breaks the app Apple is reviewing.*
 */

type AnyRecord = Record<string, unknown>;

/** Type descriptor for one field: kind, unwrapped one level, with enum members inlined. */
function describeField(field: AnyRecord): string {
  const def = (field?.def ?? (field as AnyRecord)?._zod?.def) as AnyRecord | undefined;
  let kind = String(def?.type ?? "unknown");
  const inner = def?.innerType as AnyRecord | undefined;
  if ((kind === "optional" || kind === "nullable" || kind === "default") && inner) {
    const innerDef = (inner?.def ?? (inner as AnyRecord)?._zod?.def) as AnyRecord | undefined;
    kind = `${kind}<${String(innerDef?.type ?? "unknown")}>`;
  }
  if (kind === "enum") {
    const entries = def?.entries as AnyRecord | undefined;
    if (entries) kind = `enum[${Object.values(entries).map(String).sort().join("|")}]`;
  }
  return kind;
}

function shapeOf(schemaName: string): Record<string, string> {
  const schema = (contract as unknown as AnyRecord)[schemaName] as AnyRecord | undefined;
  const shape = schema?.shape as Record<string, AnyRecord> | undefined;
  if (!shape) throw new Error(`${schemaName} is not an object schema — did it get renamed?`);
  return Object.fromEntries(Object.keys(shape).map((key) => [key, describeField(shape[key]!)]));
}

/** Captured from `main` on 2026-09-09. `contract.ts` has not changed since build 18 was cut. */
const BUILD_18_WIRE: Record<string, Record<string, string>> = {
    "matchCountsSchema": {
      "checkedIn": "number",
      "confirmed": "number",
      "expectedTurnout": "nullable<number>",
      "guestsPending": "number"
    },
    "matchDetailSchema": {
      "checkInVerificationSkipped": "optional<boolean>",
      "counts": "object",
      "durationMin": "number",
      "hostId": "string",
      "id": "string",
      "kickoffAt": "string",
      "lineup": "object",
      "lockedAt": "nullable<string>",
      "maxPlayers": "nullable<number>",
      "minPlayers": "number",
      "notes": "nullable<string>",
      "players": "array",
      "ratingReceived": "nullable<union>",
      "roles": "array",
      "slug": "string",
      "squad": "object",
      "status": "enum[at_risk|cancelled|completed|draft|filling|live|locked|settled]",
      "teamMode": "enum[auto|draft|none]",
      "venue": "object",
      "viewer": "object"
    },
    "matchRoleSchema": {
      "claimedBy": "nullable<object>",
      "isRequired": "boolean",
      "kind": "enum[ball|bibs|cones|keeper|pump]"
    },
    "matchSummarySchema": {
      "counts": "object",
      "durationMin": "number",
      "hostId": "string",
      "id": "string",
      "kickoffAt": "string",
      "lockedAt": "nullable<string>",
      "maxPlayers": "nullable<number>",
      "minPlayers": "number",
      "notes": "nullable<string>",
      "slug": "string",
      "squad": "object",
      "status": "enum[at_risk|cancelled|completed|draft|filling|live|locked|settled]",
      "teamMode": "enum[auto|draft|none]",
      "venue": "object",
      "viewer": "object"
    },
    "playerSummarySchema": {
      "avatarUrl": "nullable<string>",
      "badge": "enum[always|flaky|new|usually]",
      "displayName": "string",
      "id": "string",
      "isFoundingMember": "default<boolean>",
      "isProvisional": "boolean",
      "jerseyNo": "nullable<number>",
      "matchesPlayed": "number",
      "nickname": "default<nullable>",
      "ogBadgeRevealedAt": "default<nullable>",
      "positions": "array",
      "punctualityMinutes": "nullable<number>",
      "rating": "nullable<number>",
      "showRate": "nullable<number>",
      "snapHandle": "nullable<string>"
    },
    "squadCrestSchema": {
      "id": "enum[ball-round|bolt|boots-crossed|bull|crown|eagle|flame|lion|shield-split|shield-stripes|star|wolf]",
      "primary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]",
      "secondary": "enum[black|crimson|forest|gold|navy|orange|rose|royal|sky|slate|teal|violet|white]"
    },
    "squadMemberSchema": {
      "player": "object",
      "role": "enum[manager|member|owner]"
    },
    "squadRefSchema": {
      "crest": "default<nullable>",
      "id": "string",
      "name": "string",
      "timezone": "string"
    },
    "squadSchema": {
      "crest": "default<nullable>",
      "handle": "string",
      "id": "string",
      "isArchived": "boolean",
      "isOwner": "boolean",
      "memberCount": "number",
      "name": "string",
      "timezone": "string",
      "viewerRole": "enum[manager|member|owner]",
      "visibility": "enum[private|public]"
    },
    "userBlockSchema": {
      "blockedUserId": "string",
      "createdAt": "string",
      "displayName": "string"
    },
    "venueSchema": {
      "area": "string",
      "checkinRadiusM": "number",
      "id": "string",
      "lat": "number",
      "lng": "number",
      "name": "string"
    }
  };

/** Exact, not subset: a new member breaks every installed binary. */
const BUILD_18_ENUMS: Record<string, string> = {
    "MATCH_STATUS": "at_risk|cancelled|completed|draft|filling|live|locked|settled",
    "POSITION": "def|fwd|gk|mid",
    "RSVP": "conditional|in|out|waitlist",
    "SQUAD_ROLE": "manager|member|owner",
    "TEAM_MODE": "auto|draft|none"
  };

describe("build 18 wire compatibility — CV-178", () => {
  it.each(Object.keys(BUILD_18_WIRE))("%%s keeps every field build 18 parses", (schemaName) => {
    const current = shapeOf(schemaName);
    const baseline = BUILD_18_WIRE[schemaName]!;

    for (const [field, descriptor] of Object.entries(baseline)) {
      // Adding fields is safe; removing, renaming or retyping one is not.
      expect(current, `${schemaName}.${field} disappeared — build 18 still parses it`)
        .toHaveProperty(field);
      expect(current[field], `${schemaName}.${field} changed type`).toBe(descriptor);
    }
  });

  it("does not widen an enum any shipped binary validates", () => {
    const current: Record<string, string> = {
      MATCH_STATUS: [...MATCH_STATUS].sort().join("|"),
      TEAM_MODE: [...TEAM_MODE].sort().join("|"),
      RSVP: [...RSVP].sort().join("|"),
      SQUAD_ROLE: [...SQUAD_ROLE].sort().join("|"),
      POSITION: [...POSITION].sort().join("|"),
    };

    // Exact match on purpose. If you are adding a member for a feature that ships in build 19,
    // this test is the gate telling you it cannot deploy while build 18 is live.
    expect(current).toEqual(BUILD_18_ENUMS);
  });
});

/**
 * **Removing this file:** delete it once build 18 is no longer the binary in the store or in review.
 * Leaving it in place after that turns a real protection into a tax on every future change, which
 * is how guards stop being trusted.
 */
