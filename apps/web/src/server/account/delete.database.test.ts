import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  accounts,
  competitionEntries,
  competitions,
  events,
  matchPlayers,
  matches,
  profiles,
  pushTokens,
  sessions,
  squadInvitations,
  squadMembers,
  squads,
  users,
  venues,
  webPushSubscriptions,
} from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { ApiError } from "../errors";
import { listMyInvitations, listSquadPendingInvitations } from "../squad/invitations";
import {
  TOMBSTONE_NAME,
  anonymisedEmail,
  cancelledMatchIds,
  deleteAccount,
} from "./delete";

const NOW = new Date("2026-08-17T18:00:00.000Z");
const KICKOFF = new Date("2026-08-20T16:00:00.000Z");

describe("account deletion against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  function inserted<T>(rows: T[], label: string): T {
    const [row] = rows;
    if (!row) throw new Error(`Failed to seed ${label}`);
    return row;
  }

  async function seedUser(name: string, snapHandle: string | null = null) {
    const user = inserted(await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`,
      emailVerified: true,
      image: "https://example.invalid/photo.jpg",
    }).returning(), "user");
    await harness.db.insert(profiles).values({
      userId: user.id,
      displayName: name,
      snapHandle,
    });
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: user.id,
      accountId: `google-${crypto.randomUUID()}`,
      providerId: "google",
    });
    await harness.db.insert(sessions).values({
      id: crypto.randomUUID(),
      userId: user.id,
      token: crypto.randomUUID(),
      expiresAt: new Date(NOW.getTime() + 30 * 24 * 60 * 60_000),
    });
    await harness.db.insert(pushTokens).values({
      userId: user.id,
      token: crypto.randomUUID(),
      platform: "ios",
      lastSeenAt: NOW,
    });
    await harness.db.insert(webPushSubscriptions).values({
      userId: user.id,
      endpoint: `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`,
      p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString("base64url"),
      auth: Buffer.alloc(16, 2).toString("base64url"),
      vapidKeyId: "test-key",
      lastSeenAt: NOW,
    });
    return user;
  }

  /**
   * A match the leaver hosts, with `heirs` confirmed alongside them.
   *
   * `kickoffAt` is a parameter because **status is derived, not stored** — `deriveStatus`
   * reads the clock and the facts, so writing `status: "completed"` onto a future match
   * changes nothing. Making a match finished means finishing it.
   */
  async function seedHostedMatch(
    hostId: string,
    heirIds: readonly string[],
    kickoffAt: Date = KICKOFF,
  ) {
    const squad = inserted(await harness.db.insert(squads).values({
      name: "Deletion FC",
      normalizedHandle: `deletion-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: hostId,
    }).returning(), "squad");
    await harness.db.insert(squadMembers).values(
      [hostId, ...heirIds].map((userId) => ({ squadId: squad.id, userId })),
    );
    const venue = inserted(await harness.db.insert(venues).values({
      name: "Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning(), "venue");
    const match = inserted(await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId: squad.id,
      hostId,
      venueId: venue.id,
      kickoffAt,
      durationMin: 90,
      minPlayers: 2,
      status: "filling",
    }).returning(), "match");
    await harness.db.insert(matchPlayers).values(
      [hostId, ...heirIds].map((userId) => ({
        matchId: match.id,
        userId,
        rsvp: "in" as const,
        isVerified: true,
        rsvpAt: NOW,
      })),
    );
    return { squad, match };
  }

  async function seedOrganizerFixture(args: {
    homeAcceptedAt: Date | null;
    awayAcceptedAt: Date | null;
  }) {
    const organizer = await seedUser("Organizer");
    const homeController = await seedUser("HomeController");
    const awayController = await seedUser("AwayController");
    const home = inserted(await harness.db.insert(squads).values({
      name: "Home FC",
      normalizedHandle: `home-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: homeController.id,
    }).returning(), "home squad");
    const away = inserted(await harness.db.insert(squads).values({
      name: "Away FC",
      normalizedHandle: `away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: awayController.id,
    }).returning(), "away squad");
    await harness.db.insert(squadMembers).values([
      { squadId: home.id, userId: homeController.id, role: "owner" },
      { squadId: away.id, userId: awayController.id, role: "owner" },
    ]);
    const venue = inserted(await harness.db.insert(venues).values({
      name: "Neutral Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning(), "venue");
    const bothAccepted = args.homeAcceptedAt !== null && args.awayAcceptedAt !== null;
    const match = inserted(await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId: home.id,
      awaySquadId: away.id,
      organizerUserId: organizer.id,
      hostId: organizer.id,
      venueId: venue.id,
      kickoffAt: KICKOFF,
      durationMin: 90,
      minPlayers: bothAccepted ? 8 : 10,
      status: bothAccepted ? "filling" : "draft",
      homeSquadAcceptedAt: args.homeAcceptedAt,
      awaySquadAcceptedAt: args.awayAcceptedAt,
      homeMinPlayers: args.homeAcceptedAt ? 4 : null,
      awayMinPlayers: args.awayAcceptedAt ? 4 : null,
      homeSharesLineup: args.homeAcceptedAt ? true : null,
      awaySharesLineup: args.awayAcceptedAt ? false : null,
    }).returning(), "organizer fixture");
    return { organizer, homeController, awayController, home, away, match };
  }

  describe("organiser fixture succession", () => {
    it("cancels an organiser's competition instead of handing its fixture to a squad", async () => {
      const world = await seedOrganizerFixture({
        homeAcceptedAt: new Date("2026-08-16T10:00:00.000Z"),
        awayAcceptedAt: new Date("2026-08-16T11:00:00.000Z"),
      });
      const competition = inserted(await harness.db.insert(competitions).values({
        organizerUserId: world.organizer.id,
        name: "Deletion League",
        format: "league",
        status: "active",
      }).returning(), "competition");
      await harness.db.insert(competitionEntries).values([
        { competitionId: competition.id, squadId: world.home.id, seed: 1,
          acceptedAt: new Date("2026-08-16T10:00:00.000Z"), respondedBy: world.homeController.id },
        { competitionId: competition.id, squadId: world.away.id, seed: 2,
          acceptedAt: new Date("2026-08-16T11:00:00.000Z"), respondedBy: world.awayController.id },
      ]);
      await harness.db.update(matches).set({
        competitionId: competition.id,
        competitionRound: 1,
      }).where(eq(matches.id, world.match.id));
      const played = inserted(await harness.db.insert(matches).values({
        slug: crypto.randomUUID().slice(0, 12),
        squadId: world.home.id,
        awaySquadId: world.away.id,
        organizerUserId: world.organizer.id,
        hostId: world.organizer.id,
        venueId: world.match.venueId,
        kickoffAt: new Date("2026-08-15T16:00:00.000Z"),
        durationMin: 90,
        minPlayers: 8,
        status: "completed",
        homeSquadAcceptedAt: new Date("2026-08-14T10:00:00.000Z"),
        awaySquadAcceptedAt: new Date("2026-08-14T11:00:00.000Z"),
        homeMinPlayers: 4,
        awayMinPlayers: 4,
        homeSharesLineup: true,
        awaySharesLineup: true,
        competitionId: competition.id,
        competitionRound: 1,
        resultOutcome: "home_win",
        resultHomeScore: 2,
        resultAwayScore: 1,
        resultReportedAt: new Date("2026-08-15T18:00:00.000Z"),
        resultReportedBy: world.organizer.id,
        resultChallengeClosesAt: new Date("2026-08-18T18:00:00.000Z"),
        resultRevision: 1,
      }).returning(), "played competition fixture");

      const outcome = await deleteAccount(harness.db, {
        userId: world.organizer.id,
        now: NOW,
        // A per-fixture choice must not detach one game from the competition lifecycle.
        organizerFixtures: [{ matchId: world.match.id, action: "handover", squadId: world.home.id }],
      });

      expect(outcome.transferred).toEqual([]);
      expect(outcome.cancelled).toMatchObject([{ matchId: world.match.id }]);
      expect((await harness.db.select().from(competitions)
        .where(eq(competitions.id, competition.id)))[0])
        .toMatchObject({ status: "cancelled", cancelledAt: NOW });
      expect((await harness.db.select().from(matches).where(eq(matches.id, world.match.id)))[0])
        .toMatchObject({
          competitionId: competition.id,
          organizerUserId: world.organizer.id,
          hostId: world.organizer.id,
          status: "cancelled",
          cancelledAt: NOW,
        });
      expect((await harness.db.select().from(matches).where(eq(matches.id, played.id)))[0])
        .toMatchObject({ resultRevision: 1, status: "completed", cancelledAt: null });
    });

    it("does not orphan an organiser fixture hidden by a reversible squad suspension", async () => {
      const world = await seedOrganizerFixture({
        homeAcceptedAt: new Date("2026-08-16T10:00:00.000Z"),
        awayAcceptedAt: new Date("2026-08-16T11:00:00.000Z"),
      });
      await harness.db.update(squads).set({ suspendedAt: NOW }).where(eq(squads.id, world.home.id));

      const outcome = await deleteAccount(harness.db, { userId: world.organizer.id, now: NOW });

      expect(outcome.cancelled).toMatchObject([{ matchId: world.match.id }]);
      const [stored] = await harness.db.select().from(matches).where(eq(matches.id, world.match.id));
      expect(stored).toMatchObject({ status: "cancelled", cancelledAt: NOW });
      expect(await harness.db.select().from(accounts)
        .where(eq(accounts.userId, world.organizer.id))).toHaveLength(0);
    });

    it.each(["home", "away"] as const)(
      "cancels instead of handing an organiser fixture to an archived %s side",
      async (side) => {
        const world = await seedOrganizerFixture({
          homeAcceptedAt: new Date("2026-08-16T11:00:00.000Z"),
          awayAcceptedAt: new Date("2026-08-16T10:00:00.000Z"),
        });
        await harness.db.update(squads).set({ archivedAt: NOW }).where(eq(
          squads.id,
          side === "home" ? world.home.id : world.away.id,
        ));

        const outcome = await deleteAccount(harness.db, { userId: world.organizer.id, now: NOW });

        expect(outcome.cancelled).toMatchObject([{ matchId: world.match.id }]);
        expect(outcome.transferred).toEqual([]);
        const [stored] = await harness.db.select().from(matches).where(eq(matches.id, world.match.id));
        expect(stored).toMatchObject({ status: "cancelled", cancelledAt: NOW });
      },
    );

    it("returns the fixture to the first accepting squad without player-host succession", async () => {
      const awayAcceptedAt = new Date("2026-08-16T10:00:00.000Z");
      const homeAcceptedAt = new Date("2026-08-16T11:00:00.000Z");
      const world = await seedOrganizerFixture({ homeAcceptedAt, awayAcceptedAt });

      const outcome = await deleteAccount(harness.db, { userId: world.organizer.id, now: NOW });

      expect(outcome.transferred).toMatchObject([{ newHostId: world.awayController.id }]);
      const [stored] = await harness.db.select().from(matches).where(eq(matches.id, world.match.id));
      expect(stored).toMatchObject({
        organizerUserId: null,
        hostId: world.awayController.id,
        squadId: world.away.id,
        awaySquadId: world.home.id,
        homeSquadAcceptedAt: null,
        awaySquadAcceptedAt: homeAcceptedAt,
        homeMinPlayers: 4,
        awayMinPlayers: 4,
        homeSharesLineup: false,
        awaySharesLineup: true,
      });
    });

    it("honours an explicit accepted-squad handover instead of the automatic first", async () => {
      const world = await seedOrganizerFixture({
        homeAcceptedAt: new Date("2026-08-16T11:00:00.000Z"),
        awayAcceptedAt: new Date("2026-08-16T10:00:00.000Z"),
      });

      await deleteAccount(harness.db, {
        userId: world.organizer.id,
        now: NOW,
        organizerFixtures: [{ matchId: world.match.id, action: "handover", squadId: world.home.id }],
      });

      const [stored] = await harness.db.select().from(matches).where(eq(matches.id, world.match.id));
      expect(stored).toMatchObject({
        organizerUserId: null,
        hostId: world.homeController.id,
        squadId: world.home.id,
        awaySquadId: world.away.id,
      });
    });

    it.each([
      {
        label: "home accepted and away pending",
        homeAcceptedAt: new Date("2026-08-16T10:00:00.000Z"),
        awayAcceptedAt: null,
        expectedSide: "home" as const,
      },
      {
        label: "away accepted and home pending",
        homeAcceptedAt: null,
        awayAcceptedAt: new Date("2026-08-16T10:00:00.000Z"),
        expectedSide: "away" as const,
      },
    ])("hands back a singly accepted fixture when $label", async ({
      homeAcceptedAt,
      awayAcceptedAt,
      expectedSide,
    }) => {
      const world = await seedOrganizerFixture({ homeAcceptedAt, awayAcceptedAt });

      const outcome = await deleteAccount(harness.db, { userId: world.organizer.id, now: NOW });

      const acceptedHome = expectedSide === "home";
      expect(outcome.transferred).toMatchObject([{
        matchId: world.match.id,
        newHostId: acceptedHome ? world.homeController.id : world.awayController.id,
      }]);
      const [stored] = await harness.db.select().from(matches).where(eq(matches.id, world.match.id));
      expect(stored).toMatchObject({
        organizerUserId: null,
        hostId: acceptedHome ? world.homeController.id : world.awayController.id,
        squadId: acceptedHome ? world.home.id : world.away.id,
        awaySquadId: acceptedHome ? world.away.id : world.home.id,
        status: "filling",
        homeSquadAcceptedAt: null,
        awaySquadAcceptedAt: null,
        homeMinPlayers: 4,
        awayMinPlayers: null,
        homeSharesLineup: acceptedHome ? true : false,
        awaySharesLineup: true,
      });
      expect(await harness.db.select().from(accounts)
        .where(eq(accounts.userId, world.organizer.id))).toHaveLength(0);
    });

    it("cancels when nobody accepted, and never invents a player host", async () => {
      const world = await seedOrganizerFixture({ homeAcceptedAt: null, awayAcceptedAt: null });

      const outcome = await deleteAccount(harness.db, { userId: world.organizer.id, now: NOW });

      expect(outcome.transferred).toEqual([]);
      expect(outcome.cancelled).toHaveLength(1);
      const [stored] = await harness.db.select().from(matches).where(eq(matches.id, world.match.id));
      expect(stored).toMatchObject({
        organizerUserId: world.organizer.id,
        hostId: world.organizer.id,
        status: "cancelled",
      });
    });
  });

  describe("the identity", () => {
    it("replaces the name a roster actually renders, not only the account name", async () => {
      const user = await seedUser("Ada", "ada_snap");
      await harness.db.update(profiles).set({ socialPlatform: "instagram" })
        .where(eq(profiles.userId, user.id));

      await deleteAccount(harness.db, { userId: user.id, now: NOW });

      const [account] = await harness.db.select().from(users).where(eq(users.id, user.id));
      const [profile] = await harness.db.select().from(profiles)
        .where(eq(profiles.userId, user.id));
      expect(account).toMatchObject({ name: TOMBSTONE_NAME, image: null, emailVerified: false });
      /**
       * The one that would have been missed. Every surface resolves `displayName ?? userName`,
       * so anonymising only `users` leaves the person's chosen name on every roster.
       */
      expect(profile).toMatchObject({
        displayName: TOMBSTONE_NAME, snapHandle: null, socialPlatform: null,
      });
    });

    it("frees the real address, because re-signup is meant to work", async () => {
      const user = await seedUser("Ada");
      const [before] = await harness.db.select().from(users).where(eq(users.id, user.id));

      await deleteAccount(harness.db, { userId: user.id, now: NOW });

      const [after] = await harness.db.select().from(users).where(eq(users.id, user.id));
      expect(after?.email).toBe(anonymisedEmail(user.id));
      expect(after?.email).not.toBe(before?.email);
      // `users.email` is unique: retaining it would refuse the return sub-decision 4 accepted.
      await expect(harness.db.insert(users).values({
        id: crypto.randomUUID(),
        name: "Ada",
        email: before?.email ?? "",
        emailVerified: true,
      }).returning()).resolves.toHaveLength(1);
    });

    it("keeps the history row, which is the whole argument for anonymising", async () => {
      const user = await seedUser("Ada");

      await deleteAccount(harness.db, { userId: user.id, now: NOW });

      const rows = await harness.db.select().from(users).where(eq(users.id, user.id));
      expect(rows).toHaveLength(1);
    });
  });

  describe("what §5b believed would cascade", () => {
    /**
     * **The correction, as an assertion.** Session and native/browser push rows all cascade from
     * `users.id` - a delete anonymise never performs. Without explicit deletes the person stays
     * signed in and keeps receiving notifications, and every other test here still passes.
     */
    it("severs the session and every push destination, which no cascade reaches", async () => {
      const user = await seedUser("Ada");

      await deleteAccount(harness.db, { userId: user.id, now: NOW });

      expect(await harness.db.select().from(accounts).where(eq(accounts.userId, user.id)))
        .toHaveLength(0);
      expect(await harness.db.select().from(sessions).where(eq(sessions.userId, user.id)))
        .toHaveLength(0);
      expect(await harness.db.select().from(pushTokens).where(eq(pushTokens.userId, user.id)))
        .toHaveLength(0);
      expect(await harness.db.select().from(webPushSubscriptions)
        .where(eq(webPushSubscriptions.userId, user.id))).toHaveLength(0);
    });
  });

  describe("squad invitations", () => {
    it("closes invitations addressed to the deleted account for both chairs", async () => {
      const chair = await seedUser("Chair");
      const invitee = await seedUser("Invitee");
      const squad = inserted(await harness.db.insert(squads).values({
        name: "Invitation FC",
        normalizedHandle: `invitation-${crypto.randomUUID().slice(0, 8)}`,
        createdBy: chair.id,
      }).returning(), "squad");
      await harness.db.insert(squadMembers).values({
        squadId: squad.id, userId: chair.id, role: "owner",
      });
      const invitation = inserted(await harness.db.insert(squadInvitations).values({
        squadId: squad.id,
        inviteeId: invitee.id,
        invitedBy: chair.id,
      }).returning(), "invitation");

      await deleteAccount(harness.db, { userId: invitee.id, now: NOW });

      const [stored] = await harness.db.select().from(squadInvitations)
        .where(eq(squadInvitations.id, invitation.id));
      expect(stored).toMatchObject({ status: "declined", respondedAt: NOW });
      await expect(listMyInvitations(harness.db, invitee.id)).resolves.toEqual([]);
      await expect(listSquadPendingInvitations(harness.db, {
        squadId: squad.id, viewerId: chair.id,
      })).resolves.toEqual([]);
    });

    it("keeps invitations the deleted person sent valid for the squad", async () => {
      const sender = await seedUser("Sender");
      const successor = await seedUser("Successor");
      const invitee = await seedUser("Invitee");
      const squad = inserted(await harness.db.insert(squads).values({
        name: "Surviving FC",
        normalizedHandle: `surviving-${crypto.randomUUID().slice(0, 8)}`,
        createdBy: sender.id,
      }).returning(), "squad");
      await harness.db.insert(squadMembers).values([
        { squadId: squad.id, userId: sender.id, role: "owner" },
        { squadId: squad.id, userId: successor.id, role: "manager" },
      ]);
      const invitation = inserted(await harness.db.insert(squadInvitations).values({
        squadId: squad.id,
        inviteeId: invitee.id,
        invitedBy: sender.id,
      }).returning(), "invitation");

      await deleteAccount(harness.db, { userId: sender.id, now: NOW });

      const [stored] = await harness.db.select().from(squadInvitations)
        .where(eq(squadInvitations.id, invitation.id));
      expect(stored).toMatchObject({ status: "pending", respondedAt: null });
      const received = await listMyInvitations(harness.db, invitee.id);
      expect(received).toHaveLength(1);
      expect(received[0]).toMatchObject({
        id: invitation.id,
        invitedByName: TOMBSTONE_NAME,
        squad: { id: squad.id },
      });
    });
  });

  describe("a hosted match", () => {
    it("transfers to a confirmed squad member and names them", async () => {
      const host = await seedUser("Host");
      const heir = await seedUser("Heir");
      const { match, squad } = await seedHostedMatch(host.id, [heir.id]);

      const outcome = await deleteAccount(harness.db, { userId: host.id, now: NOW });

      expect(outcome.transferred).toEqual([{
        matchId: match.id,
        slug: match.slug,
        venueName: "Field",
        newHostId: heir.id,
        newHostName: "Heir",
      }]);
      expect(outcome.cancelled).toEqual([]);
      const [moved] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
      expect(moved?.hostId).toBe(heir.id);
      expect(moved?.status).not.toBe("cancelled");
      const [owned] = await harness.db.select().from(squads).where(eq(squads.id, squad.id));
      expect(owned?.createdBy).toBe(heir.id);
      expect(await harness.db.select().from(squadMembers)
        .where(eq(squadMembers.userId, host.id))).toHaveLength(0);
    });

    /**
     * **CV-175 reproduction.** The owner's deletion failed with *"Match not found"* after the App
     * Review take. `loadMatchForUpdate` throws that string from two places, and the second fires
     * when the match's squad is not active — so **any hosted match in a suspended squad aborts the
     * entire account deletion**, leaving the account intact.
     *
     * Whether the owner's squad was suspended is not established. What this pins is that the
     * symptom is reachable and that one odd match must not be able to block deletion, which Apple
     * requires to work.
     */
    it("still deletes the account when a hosted match cannot be loaded", async () => {
      const host = await seedUser("Host");
      const heir = await seedUser("Heir");
      const { squad } = await seedHostedMatch(host.id, [heir.id]);
      await harness.db.update(squads).set({ suspendedAt: NOW }).where(eq(squads.id, squad.id));

      await deleteAccount(harness.db, { userId: host.id, now: NOW });

      const [tombstoned] = await harness.db.select({ displayName: profiles.displayName })
        .from(profiles).where(eq(profiles.userId, host.id));
      expect(tombstoned?.displayName).toBe(TOMBSTONE_NAME);
    });

    /**
     * **The wider half of CV-175, and the reason the hosted-match framing was too narrow.**
     *
     * The roster loop walks every match this account ever *played* in, so it reaches squads the
     * person neither created nor controls. Here the deleting user hosts nothing — they merely
     * RSVP'd to somebody else's ball, whose squad was later suspended. Before the fix that alone
     * failed the entire deletion with *"Match not found"*.
     */
    /**
     * **A silent skip is the signal we most need — CV-175, Claude OG's second question.**
     *
     * Everything around this path records an event with a reason. Without one, a deletion that
     * quietly skipped a match would be invisible in production, and the very trace that would
     * identify the owner's trigger is the one being discarded.
     *
     * `matchId` is null on the row because `events.match_id` is a foreign key and one skip branch
     * is *the match is not there*; the id travels in the payload instead.
     */
    it("records why a match was skipped, so a silent skip cannot happen unseen", async () => {
      const host = await seedUser("Host");
      const heir = await seedUser("Heir");
      const { squad, match } = await seedHostedMatch(host.id, [heir.id]);
      await harness.db.update(squads).set({ suspendedAt: NOW }).where(eq(squads.id, squad.id));
      // Isolate the hosted loop so the same user's roster-loop event cannot make this pass.
      await harness.db.delete(matchPlayers).where(eq(matchPlayers.userId, host.id));

      await deleteAccount(harness.db, { userId: host.id, now: NOW });

      const skipped = await harness.db.select({
        kind: events.kind,
        userId: events.userId,
        matchId: events.matchId,
        payload: events.payload,
      })
        .from(events).where(eq(events.kind, "account.delete_match_skipped"));
      expect(skipped).toEqual([{
        kind: "account.delete_match_skipped",
        userId: host.id,
        matchId: null,
        payload: { matchId: match.id, scope: "hosted" },
      }]);
    });

    it("deletes a non-host who only ever joined a match in a squad since suspended", async () => {
      const owner = await seedUser("Owner");
      const joiner = await seedUser("Joiner");
      const { squad, match } = await seedHostedMatch(owner.id, [joiner.id]);
      await harness.db.update(squads).set({ suspendedAt: NOW }).where(eq(squads.id, squad.id));

      await deleteAccount(harness.db, { userId: joiner.id, now: NOW });

      const [tombstoned] = await harness.db.select({ displayName: profiles.displayName })
        .from(profiles).where(eq(profiles.userId, joiner.id));
      expect(tombstoned?.displayName).toBe(TOMBSTONE_NAME);
      expect(await harness.db.select({
        kind: events.kind,
        userId: events.userId,
        matchId: events.matchId,
        payload: events.payload,
      }).from(events).where(eq(events.kind, "account.delete_match_skipped"))).toEqual([{
        kind: "account.delete_match_skipped",
        userId: joiner.id,
        matchId: null,
        payload: { matchId: match.id, scope: "roster" },
      }]);
    });

    it("cancels when nobody is eligible, and says why without naming anybody", async () => {
      const host = await seedUser("Host");
      const { match } = await seedHostedMatch(host.id, []);

      const outcome = await deleteAccount(harness.db, { userId: host.id, now: NOW });

      expect(outcome.transferred).toEqual([]);
      expect(outcome.cancelled).toHaveLength(1);
      expect(outcome.cancelled[0]?.reason).not.toContain("Host");
      const [called] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
      expect(called?.status).toBe("cancelled");
      expect(cancelledMatchIds(outcome)).toEqual([match.id]);
    });

    it("tells the people who were coming, and never the person leaving", async () => {
      const host = await seedUser("Host");
      const comer = await seedUser("Comer");
      // A confirmed player who cannot inherit: in the match, not in the squad.
      const { match } = await seedHostedMatch(host.id, []);
      await harness.db.insert(matchPlayers).values({
        matchId: match.id, userId: comer.id, rsvp: "in", isVerified: true, rsvpAt: NOW,
      });

      const outcome = await deleteAccount(harness.db, { userId: host.id, now: NOW });

      expect(outcome.cancelled[0]?.notifyUserIds).toEqual([comer.id]);
      expect(outcome.cancelled[0]?.notifyUserIds).not.toContain(host.id);
    });

    it("leaves a finished match alone, because moving it would rewrite what happened", async () => {
      const host = await seedUser("Host");
      const heir = await seedUser("Heir");
      // Kicked off three hours ago and ran ninety minutes: finished by the clock.
      const { match } = await seedHostedMatch(
        host.id, [heir.id], new Date(NOW.getTime() - 3 * 60 * 60_000),
      );

      const outcome = await deleteAccount(harness.db, { userId: host.id, now: NOW });

      expect(outcome).toEqual({ transferred: [], cancelled: [] });
      const [untouched] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
      /**
       * "Left alone" means nothing was written, which is what these assert. Checking the
       * stored `status` for `completed` would be asserting the derivation — the column still
       * reads `filling` here, and that it is *unchanged* is the actual claim.
       */
      expect(untouched?.hostId).toBe(host.id);
      expect(untouched?.cancelledAt).toBeNull();
    });
  });

  describe("a deleted player is no longer a player — Codex New's blocker", () => {
    /**
     * **Consequence one.** Anonymising kept the roster row, so a non-host who deleted their
     * account stayed `countsAsConfirmed` for a match they cannot attend, RSVP to, or be
     * notified about. The squad plans around ten and nine turn up.
     */
    it("leaves the roster of a future match, so nobody is counted who is gone", async () => {
      const host = await seedUser("Host");
      const leaver = await seedUser("Leaver");
      const { match } = await seedHostedMatch(host.id, [leaver.id]);

      await deleteAccount(harness.db, { userId: leaver.id, now: NOW });

      const roster = await harness.db.select().from(matchPlayers)
        .where(eq(matchPlayers.matchId, match.id));
      expect(roster.map((row) => row.userId)).toEqual([host.id]);
    });

    it("leaves squad rosters too, so a tombstone consumes no live member slot", async () => {
      const host = await seedUser("Host");
      const leaver = await seedUser("Leaver");
      const { squad } = await seedHostedMatch(host.id, [leaver.id]);

      await deleteAccount(harness.db, { userId: leaver.id, now: NOW });

      const members = await harness.db.select().from(squadMembers)
        .where(eq(squadMembers.squadId, squad.id));
      expect(members.map((row) => row.userId)).toEqual([host.id]);
    });

    /** History is the reason anonymise was chosen over hard delete. It must survive. */
    it("keeps the roster of a finished match, which is the whole argument for anonymising", async () => {
      const host = await seedUser("Host");
      const leaver = await seedUser("Leaver");
      const { match } = await seedHostedMatch(
        host.id, [leaver.id], new Date(NOW.getTime() - 3 * 60 * 60_000),
      );

      await deleteAccount(harness.db, { userId: leaver.id, now: NOW });

      const roster = await harness.db.select().from(matchPlayers)
        .where(eq(matchPlayers.matchId, match.id));
      expect(roster.map((row) => row.userId).sort()).toEqual([host.id, leaver.id].sort());
    });

    it("keeps checked-in history when an account is deleted during a live match", async () => {
      const host = await seedUser("Host");
      const leaver = await seedUser("Leaver");
      const { match } = await seedHostedMatch(
        host.id, [leaver.id], new Date(NOW.getTime() - 30 * 60_000),
      );
      const checkedInAt = new Date(NOW.getTime() - 20 * 60_000);
      await harness.db.update(matchPlayers).set({ checkedInAt, attendance: "present" })
        .where(eq(matchPlayers.userId, leaver.id));

      await deleteAccount(harness.db, { userId: leaver.id, now: NOW });

      const [historical] = await harness.db.select().from(matchPlayers)
        .where(eq(matchPlayers.userId, leaver.id));
      expect(historical).toMatchObject({
        matchId: match.id,
        checkedInAt,
        attendance: "present",
      });
    });

    /**
     * **Consequence two, and the worse one.** A tombstone left in the squad and on the roster
     * was selectable as a new host, so a later deletion transferred the match to somebody who
     * no longer exists and returned `newHostName: "Former player"` — the orphaned host
     * sub-decision 1 exists to prevent, arriving through the door the fix opened.
     *
     * **This is the ordering case, not the race, and the name says so.** The first deletion is
     * already committed when the second runs. Codex New also required the check be safe against
     * a deletion committing *while* yours runs; that is `for("update")` in
     * `userIdsWithAccounts` and **it is not what this asserts** — per CV-62 no test in this
     * harness can, because PGlite serialises transactions and would pass an unprotected
     * implementation just as happily.
     */
    it("never hands a match to a tombstone committed before it; it cancels instead", async () => {
      const host = await seedUser("Host");
      const ghost = await seedUser("Ghost");
      const { match, squad } = await seedHostedMatch(host.id, [ghost.id]);
      // The ghost deletes first, in a different squad, so their rows here are untouched.
      await harness.db.update(users).set({ name: TOMBSTONE_NAME }).where(eq(users.id, ghost.id));
      await harness.db.delete(accounts).where(eq(accounts.userId, ghost.id));
      // Re-seat them on this roster and in this squad, exactly as anonymise-in-place leaves them.
      await harness.db.insert(matchPlayers).values({
        matchId: match.id, userId: ghost.id, rsvp: "in", isVerified: true, rsvpAt: NOW,
      }).onConflictDoNothing();
      await harness.db.insert(squadMembers).values({ squadId: squad.id, userId: ghost.id })
        .onConflictDoNothing();

      const outcome = await deleteAccount(harness.db, { userId: host.id, now: NOW });

      expect(outcome.transferred).toEqual([]);
      expect(outcome.cancelled).toHaveLength(1);
      const [called] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
      expect(called?.hostId).toBe(host.id);
      expect(called?.status).toBe("cancelled");
    });
  });

  it("records the deletion, so a later rejoin can tell this happened", async () => {
    const user = await seedUser("Ada");

    await deleteAccount(harness.db, { userId: user.id, now: NOW });

    const logged = await harness.db.select().from(events).where(eq(events.userId, user.id));
    expect(logged.map((row) => row.kind)).toContain("account.deleted");
  });

  it("refuses an account that is not there", async () => {
    await expect(deleteAccount(harness.db, { userId: crypto.randomUUID(), now: NOW }))
      .rejects.toBeInstanceOf(ApiError);
  });

});
