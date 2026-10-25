import { and, asc, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { accounts, matches, profiles, squadMembers, squads, userBlocks, users, type Db } from "@campus-ball/db";
import { normalizeSquadHandle, squadCrest } from "@campus-ball/shared/squad";
import { resolveSquadTimeZone } from "@campus-ball/shared/time";
import type { CreateSquadInput, Squad, SquadSearchResult } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { prepareRecruitQualification, recordRecruitQualification } from '../referrals/reward-notice';
import { retryPostgresDeadlock } from '../account/delete';
import type { DbLike } from "../match/repository";
import { acceptableName } from "../moderation/name-filter";
import { loadSquadResultRecords } from "./results";

/**
 * Discovery and membership — CB-34, the server half of CB-28's four operations.
 *
 * **These landed in the contract, `MatchApi` and the http client with no routes behind
 * them**, which OG filed as CB-34 at merge time rather than letting a sweep rediscover it
 * later. That was the right call and this closes it: `listVenues` and `addPlayer` both sat in
 * this state for months, and what made them dead rather than staged was that nothing but
 * memory tracked the second half.
 */

/**
 * `memberCount` is computed by the database rather than carried on the squad row.
 *
 * A stored counter is the CN-16 duplication with a clock attached: it is wrong the first time
 * a join or a leave misses it, and nothing ever tells you. The mock derives it from
 * `memberIds` for the same reason, so the two agree by construction rather than by upkeep.
 */
function liveMemberCounts(db: Db) {
  return db
    .select({
      squadId: squadMembers.squadId,
      // One person may have more than one provider account. Accounts establish that the
      // membership is live, while the membership id keeps that person counted only once.
      value: sql<number>`count(distinct ${squadMembers.id})::int`.as("member_count"),
    })
    .from(squadMembers)
    .innerJoin(accounts, eq(accounts.userId, squadMembers.userId))
    .groupBy(squadMembers.squadId)
    .as("live_member_counts");
}

/** A squad name is at most 40 characters, so a longer discovery needle cannot add a match. */
export const MAX_SQUAD_SEARCH_LENGTH = 40;

/**
 * **The ceiling `popularSquads` was missing.** The route's own docblock explains that it is
 * session-gated so as not to *"publish a ranked index of every group in the product"* — but
 * `limit` arrives from the query string, and the guard only rejected values below 1. Any signed-in
 * caller could ask for `?limit=100000` and receive exactly the ranked index the gating exists to
 * withhold, which is the same defect a lower bound alone always leaves.
 *
 * Ten rather than three: the caller asks for three, and a ceiling should bound abuse rather than
 * hard-code one screen's appetite.
 */
export const MAX_POPULAR_SQUADS = 10;

export async function listMySquads(db: Db, userId: string): Promise<Squad[]> {
  const counts = liveMemberCounts(db);
  const rows = await db
    .select({
      id: squads.id,
      name: squads.name,
      handle: squads.normalizedHandle,
      crest: squads.crest,
      crestPrimary: squads.crestPrimary,
      crestSecondary: squads.crestSecondary,
      createdBy: squads.createdBy,
      role: squadMembers.role,
      archivedAt: squads.archivedAt,
      timezone: squads.timezone,
      visibility: squads.visibility,
      memberCount: sql<number>`coalesce(${counts.value}, 0)::int`,
    })
    .from(squads)
    .innerJoin(squadMembers, eq(squadMembers.squadId, squads.id))
    .leftJoin(counts, eq(counts.squadId, squads.id))
    .where(and(eq(squadMembers.userId, userId), isNull(squads.suspendedAt)))
    .orderBy(squads.name);

  const records = await loadSquadResultRecords(db, rows.map(row => row.id));
  return rows.map((row) => ({
    resultRecord: records.get(row.id) ?? null,
    id: row.id,
    name: row.name,
    handle: row.handle,
    crest: squadCrest(row.crest, row.crestPrimary, row.crestSecondary),
    memberCount: row.memberCount,
    isArchived: row.archivedAt !== null,
    isOwner: row.createdBy === userId,
    viewerRole: row.createdBy === userId ? "owner" : row.role,
    timezone: row.timezone,
    visibility: row.visibility,
  }));
}

/**
 * Global search over name and handle.
 *
 * **Returns `SquadSearchResult`, never `Squad`.** This answers a stranger about public squads,
 * so it carries a name, a handle and a size, and nothing about who is in it. Private squads are
 * excluded before shaping. The two are separate schemas rather than one being a
 * subset of the other precisely so a field added to the member view cannot arrive here by
 * accident, which is how `publicMatchSchema` was nearly widened in CB-12.
 *
 * **Archived squads are excluded**, because `joinSquad` refuses them — listing one offers a
 * door that does not open.
 *
 * **An empty query returns nothing rather than everything.** "Show me every squad in the
 * system" is not a question this screen asks, and answering it turns a search box into a
 * directory of every group in the product.
 */
export async function searchSquads(db: Db, query: string): Promise<SquadSearchResult[]> {
  const needle = query.trim();
  if (needle === "") return [];
  if (needle.length > MAX_SQUAD_SEARCH_LENGTH) {
    throw new ApiError(
      "validation_failed",
      `Squad search must be ${MAX_SQUAD_SEARCH_LENGTH} characters or fewer`,
    );
  }

  // `%` and `_` are SQL wildcards, not user-facing search syntax. Without escaping them,
  // searching for either character turns this deliberately non-directory endpoint into a
  // directory of every squad. PostgreSQL uses backslash as LIKE's default escape character.
  const literalNeedle = needle.replace(/[\\%_]/g, "\\$&");
  const pattern = `%${literalNeedle}%`;
  const counts = liveMemberCounts(db);
  const rows = await db
    .select({
      id: squads.id,
      name: squads.name,
      handle: squads.normalizedHandle,
      crest: squads.crest,
      crestPrimary: squads.crestPrimary,
      crestSecondary: squads.crestSecondary,
      memberCount: sql<number>`coalesce(${counts.value}, 0)::int`,
    })
    .from(squads)
    .leftJoin(counts, eq(counts.squadId, squads.id))
    .where(and(
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
      eq(squads.visibility, "public"),
      or(ilike(squads.name, pattern), ilike(squads.normalizedHandle, pattern)),
    ))
    .orderBy(squads.name)
    .limit(20);

  // Built field by field rather than spread: the row carries the raw `crestPrimary` and
  // `crestSecondary` columns, and spreading would publish those internal names to a stranger
  // alongside the assembled crest. The "safe discovery data" test caught exactly that.
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    handle: row.handle,
    memberCount: row.memberCount,
    crest: squadCrest(row.crest, row.crestPrimary, row.crestSecondary),
  }));
}

/**
 * Resolves the public squad-link surface without first establishing whether a handle exists.
 *
 * The availability predicates belong in the same indexed lookup as the handle. A two-step
 * "find, then decide" implementation would give private, archived and suspended squads a
 * different control-flow path from an unknown handle, as well as making it easy for a later
 * caller to publish a field from the rejected row. All four closed states therefore collapse
 * to the same `null` value from one query.
 */
export async function findPublicSquadByHandle(
  db: Db,
  handle: string,
): Promise<SquadSearchResult | null> {
  /**
   * **Read the link by the rule that made the handle** (reviewer, 2026-09-26). A handle is
   * `normalizeSquadHandle(name)`, so a link typed or pasted as `/s/Link-United` or `/s/link%20united`
   * still names `link-united`. The rule is idempotent on a real handle, and the answer is still one of
   * two shapes, so this widens what opens without widening what can be learned.
   */
  const wanted = normalizeSquadHandle(handle);
  const counts = liveMemberCounts(db);
  const [row] = await db
    .select({
      id: squads.id,
      name: squads.name,
      handle: squads.normalizedHandle,
      crest: squads.crest,
      crestPrimary: squads.crestPrimary,
      crestSecondary: squads.crestSecondary,
      memberCount: sql<number>`coalesce(${counts.value}, 0)::int`,
    })
    .from(squads)
    .leftJoin(counts, eq(counts.squadId, squads.id))
    .where(and(
      eq(squads.normalizedHandle, wanted),
      eq(squads.visibility, "public"),
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
    ))
    .limit(1);

  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    handle: row.handle,
    memberCount: row.memberCount,
    crest: squadCrest(row.crest, row.crestPrimary, row.crestSecondary),
  };
}

/**
 * The `n` most popular public squads — CV-135, offered at orientation so someone does not
 * create a duplicate "Mandem FC" not knowing the real one already exists.
 *
 * **"Popular" is member count, restricted to squads that have hosted at least one match ever.**
 * That restriction is the whole point and it is not a detail: `memberCount` alone rewards a
 * squad that accumulated members — through the legacy-squad migration, say — and never actually
 * organised a game, over a smaller squad that plays every week. A squad with zero matches has no
 * evidence it is "the real one" for anybody, regardless of how many rows sit in
 * `squad_members`. Ranking is member count only among that qualifying set — no recency window,
 * because "has this squad ever played" already answers the question this row exists to ask, and
 * a time threshold would be one more number to justify for no reason this feature needs.
 *
 * **Same shape as `searchSquads` on purpose**, and reviewed against the same three rules before
 * writing a line: `SquadSearchResult`, never `Squad` — this still answers a stranger, before
 * they have joined anything. Archived and private squads excluded the identical way. Ties break
 * on name, for the same determinism reason `searchSquads` orders by it.
 */
export async function popularSquads(db: Db, limit = 3): Promise<SquadSearchResult[]> {
  // `limit` crosses the wire as an optional query param, so it needs the same boundary check
  // `searchSquads` gives its own input: a non-finite or non-positive value reaching `.limit()`
  // is a driver-level error with no useful message, not a validation one this caller can act on.
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_POPULAR_SQUADS) {
    throw new ApiError(
      "validation_failed",
      `Squad popularity limit must be a positive integer no greater than ${MAX_POPULAR_SQUADS}`,
    );
  }

  const hasHostedAMatch = sql<boolean>`exists (
    select 1 from ${matches} where ${matches.squadId} = ${squads.id}
  )`;
  const counts = liveMemberCounts(db);
  const memberCountExpr = sql<number>`coalesce(${counts.value}, 0)::int`;

  const rows = await db
    .select({
      id: squads.id,
      name: squads.name,
      handle: squads.normalizedHandle,
      crest: squads.crest,
      crestPrimary: squads.crestPrimary,
      crestSecondary: squads.crestSecondary,
      memberCount: memberCountExpr,
    })
    .from(squads)
    .leftJoin(counts, eq(counts.squadId, squads.id))
    .where(and(
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
      eq(squads.visibility, "public"),
      hasHostedAMatch,
    ))
    .orderBy(desc(memberCountExpr), asc(squads.name))
    .limit(limit);

  // Built field by field rather than spread: the row carries the raw `crestPrimary` and
  // `crestSecondary` columns, and spreading would publish those internal names to a stranger
  // alongside the assembled crest. The "safe discovery data" test caught exactly that.
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    handle: row.handle,
    memberCount: row.memberCount,
    crest: squadCrest(row.crest, row.crestPrimary, row.crestSecondary),
  }));
}

/**
 * Creates a squad and joins the creator to it, in one transaction.
 *
 * **The handle is derived, never supplied**, by the same `normalizeSquadHandle` migration
 * 0001 used to backfill — so the server, the mock and the database cannot disagree about what
 * a name normalises to.
 *
 * A colliding handle is `validation_failed` rather than a silent suffix: inventing
 * `calvin-ballers-2` hands somebody a squad they did not ask to create and makes the two
 * indistinguishable in search. Uniqueness sits on the handle rather than the name because the
 * display name may change later while the join target must not.
 *
 * The membership insert shares the transaction because a squad with no members is a squad
 * nobody can reach: its creator would have to find it through search and join their own
 * squad, and until they did, `listMySquads` would not show it.
 */
export async function createSquad(
  db: Db,
  args: { userId: string; input: CreateSquadInput },
): Promise<Squad> {
  const name = acceptableName(args.input.name, "Squad name");
  const handle = normalizeSquadHandle(name);
  if (handle === "") {
    throw new ApiError("validation_failed", "That name has no letters or numbers in it");
  }

  try {
    return await retryPostgresDeadlock(() => db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: squads.id })
        .from(squads)
        .where(eq(squads.normalizedHandle, handle));
      if (existing) {
        throw new ApiError("validation_failed", "A squad with that name already exists");
      }

      // CV-138 review finding: this insert never wrote a submitted crest at all, so the
      // picker's choice was silently discarded on every real creation while the mock (which
      // does `crest: input.crest ?? null`) worked fine — the exact "mock agreed with the
      // mistake" shape this board has been burned by before. `input.crest` is already a
      // validated `SquadCrestChoice | null | undefined` by the time it reaches here; the HTTP
      // boundary's `parseJson` rejects an unrecognised shape before this function ever runs.
      const crest = args.input.crest ?? null;
      const [squad] = await tx.insert(squads).values({
        name,
        normalizedHandle: handle,
        createdBy: args.userId,
        crest: crest === null ? null : crest.id,
        crestPrimary: crest === null ? null : crest.primary,
        crestSecondary: crest === null ? null : crest.secondary,
        // Resolved, never taken as given. The client offers its own zone and this is the only
        // place that decides whether it is usable; an unusable one seats the squad in the
        // default rather than refusing a creation over a field nobody was asked to fill in.
        timezone: resolveSquadTimeZone(args.input.timezone),
      }).returning();
      if (!squad) throw new Error("Squad insert returned no row");
      const qualification = await prepareRecruitQualification(tx, args.userId);
      await tx.insert(squadMembers).values({ squadId: squad.id, userId: args.userId, role: "owner" });
      await recordRecruitQualification(tx, qualification);

      return {
        resultRecord: { wins: 0, draws: 0, losses: 0, disputesRaised: 0, unreportedAsHome: 0 },
        id: squad.id,
        name: squad.name,
        handle: squad.normalizedHandle,
        crest: squadCrest(squad.crest, squad.crestPrimary, squad.crestSecondary),
        memberCount: 1,
        isArchived: false,
        isOwner: true,
        viewerRole: "owner",
        timezone: squad.timezone,
        visibility: squad.visibility,
      };
    }));
  } catch (error) {
    // The pre-check gives the common path a useful message, while the unique index settles
    // concurrent creates. Map the loser's 23505 to the same contract error instead of leaking
    // it as a generic 500.
    if (isUniqueConstraintViolation(error)) {
      throw new ApiError("validation_failed", "A squad with that name already exists");
    }
    throw error;
  }
}

export function isUniqueConstraintViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error &&
    (error as { code?: unknown }).code === "23505";
}

/**
 * Public joining is immediate; private joining is admitted only by invitation acceptance.
 *
 * **Idempotent by conflict clause rather than by a read-then-write.** `schema.ts` declares a
 * unique `(squad_id, user_id)` index, so `onConflictDoNothing` lets the database settle a
 * double tap instead of a check that two simultaneous requests can both pass. The mock's
 * `includes` guard is the same rule expressed the only way an array can express it.
 */
export async function joinSquad(
  db: Db,
  args: { squadId: string; userId: string },
): Promise<Squad> {
  return (await joinSquadWithNotice(db, args)).squad;
}

/**
 * **"X joined your squad" — owner, 2026-10-01: every other member hears about a new member.**
 *
 * Worked out inside the joining transaction, so the recipients are exactly the members at the
 * moment of the join, and produced only when a membership row was actually inserted: a double
 * tap, or someone who is already a member, tells nobody anything. The route sends it after
 * commit, the same split as the visibility notice.
 *
 * Live accounts only (a deleted account keeps its membership row as a tombstone), and a block in
 * either direction drops that member: a block hides both people from each other, and a push
 * naming the blocked person would undo it.
 */
export type SquadJoinNotice = {
  squadId: string;
  squadName: string;
  joinerName: string;
  memberIds: string[];
};

export async function squadJoinNotice(
  db: DbLike,
  args: { squadId: string; squadName: string; joinerId: string },
): Promise<SquadJoinNotice | null> {
  const [joiner] = await db
    .select({ displayName: profiles.displayName, accountName: users.name })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(users.id, args.joinerId));
  // `profiles.displayName` first, falling back to the account name: the order `leave.ts` uses.
  const joinerName = joiner?.displayName?.trim() || joiner?.accountName?.trim() || "";
  if (!joinerName) return null;

  const members = await db
    .selectDistinct({ userId: squadMembers.userId })
    .from(squadMembers)
    .innerJoin(accounts, eq(accounts.userId, squadMembers.userId))
    .where(and(eq(squadMembers.squadId, args.squadId), ne(squadMembers.userId, args.joinerId)));
  if (members.length === 0) return null;

  const blocks = await db
    .select({ blockerId: userBlocks.blockerId, blockedUserId: userBlocks.blockedUserId })
    .from(userBlocks)
    .where(or(eq(userBlocks.blockerId, args.joinerId), eq(userBlocks.blockedUserId, args.joinerId)));
  const blocked = new Set(blocks.map((row) =>
    row.blockerId === args.joinerId ? row.blockedUserId : row.blockerId));
  const memberIds = members.map((row) => row.userId).filter((id) => !blocked.has(id)).sort();
  return memberIds.length === 0
    ? null
    : { squadId: args.squadId, squadName: args.squadName, joinerName, memberIds };
}

/** `joinSquad`, plus the post-commit join notice when this request created the membership. */
export async function joinSquadWithNotice(
  db: Db,
  args: { squadId: string; userId: string },
): Promise<{ squad: Squad; notification: SquadJoinNotice | null }> {
  return retryPostgresDeadlock(() => db.transaction(async (tx) => {
    const { squad, inserted } = await joinSquadMembership(tx, args);

    /**
     * Counted straight off `squad_members` rather than through the correlated subquery used
     * by the reads above. Selecting only that fragment, with no real column beside it,
     * returned 0 here — caught by a database test rather than by reading, which is the whole
     * argument for the harness. A direct count is also the more obvious thing at a write.
     */
    const [counted] = await tx
      .select({ value: sql<number>`count(*)::int` })
      .from(squadMembers)
      .where(and(
        eq(squadMembers.squadId, args.squadId),
        inArray(squadMembers.userId, tx.select({ userId: accounts.userId }).from(accounts)),
      ));

    const notification = inserted
      ? await squadJoinNotice(tx, { squadId: squad.id, squadName: squad.name, joinerId: args.userId })
      : null;

    return {
      squad: {
        resultRecord: (await loadSquadResultRecords(tx, [squad.id])).get(squad.id) ?? null,
        id: squad.id,
        name: squad.name,
        handle: squad.normalizedHandle,
        crest: squadCrest(squad.crest, squad.crestPrimary, squad.crestSecondary),
        memberCount: counted?.value ?? 0,
        isArchived: false,
        isOwner: squad.createdBy === args.userId,
        viewerRole: squad.createdBy === args.userId ? "owner" : "member",
        timezone: squad.timezone,
        visibility: squad.visibility,
      },
      notification,
    };
  }));
}

/**
 * The membership write shared by an interactive join, first-sign-in bootstrap, and the
 * existing-account backfill.
 *
 * Kept transaction-safe rather than making the bootstrap insert `squad_members` directly:
 * admission policy, archived-squad refusal, and idempotency are one operation. The
 * caller owns the transaction because Better Auth must create the user, profile, and first
 * membership atomically, while the public `joinSquad` operation opens its own transaction.
 */
export async function joinSquadMembership(
  db: DbLike,
  args: {
    squadId: string;
    userId: string;
    /** Only Better Auth's user-creation transaction may precede the account insert. */
    accountIsBeingCreated?: boolean;
    /** Explicit internal paths that may admit a new member to a private squad. */
    admission?: "open" | "invitation" | "bootstrap";
  },
): Promise<{ squad: typeof squads.$inferSelect; inserted: boolean }> {
  /**
   * Lock the identity before the squad, matching account deletion's order. A request may
   * already have authenticated while account deletion was starting; requiring the durable
   * account row here prevents that in-flight request from recreating a live membership for a
   * tombstone after deletion took its membership snapshot.
   */
  if (!args.accountIsBeingCreated) {
    const activeAccounts = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.userId, args.userId))
      .orderBy(asc(accounts.id))
      .for("update");
    if (activeAccounts.length === 0) {
      throw new ApiError("not_found", "Account not found");
    }
  }

  /**
   * Last-member departure takes this same lock before archiving. Without it, a join can read
   * an active squad, wait while the last member archives it, then insert after the archive
   * commits. Serialising the check and insert makes "archived squads cannot be joined" true
   * under concurrency rather than only in sequential tests.
   */
  const [squad] = await db.select().from(squads).where(eq(squads.id, args.squadId))
    .for("update");
  if (!squad) throw new ApiError("squad_not_found", "Squad not found");
  if (squad.suspendedAt !== null) {
    throw new ApiError("squad_not_found", "Squad not found");
  }
  if (squad.archivedAt !== null) {
    throw new ApiError("squad_archived", "This squad has been archived");
  }

  if (squad.visibility === "private"
    && args.admission !== "invitation"
    && args.admission !== "bootstrap") {
    const [existingMembership] = await db.select({ id: squadMembers.id })
      .from(squadMembers)
      .where(and(
        eq(squadMembers.squadId, args.squadId),
        eq(squadMembers.userId, args.userId),
      ));
    if (!existingMembership) {
      throw new ApiError("forbidden", "This squad is invite only");
    }
  }

  const qualification = await prepareRecruitQualification(db, args.userId);
  const inserted = await db.insert(squadMembers)
    .values({ squadId: args.squadId, userId: args.userId })
    .onConflictDoNothing()
    .returning({ id: squadMembers.id });
  if (inserted.length) await recordRecruitQualification(db, qualification);

  return { squad, inserted: inserted.length === 1 };
}
