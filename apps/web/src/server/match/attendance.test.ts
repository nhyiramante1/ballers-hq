import { describe, expect, it, vi } from "vitest";
// Transaction scripts stop at the durable adjudication boundary. Real DB rating tests exercise delivery.
vi.mock("../rating/service", () => ({ maybeRevealRatingsEarly: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../push/rating-prompts", () => ({ notifyRatingPrompt: vi.fn().mockResolvedValue({ claimed: 0 }) }));
import type { Db } from "@campus-ball/db";
import { dropOutCutoff } from "@campus-ball/shared/reminders";
import { DEMO_HOST_ID } from "../demo-match/config";
import {
  adjudicateNoShows,
  decideVouch,
  lockedSnapshotPlayerIds,
  lockSnapshotPayload,
  resolvedSnapshotPlayerIds,
  selectNoShowCandidates,
} from "./attendance";

type DeferredResult = unknown | (() => unknown);

type ScriptedTransaction = {
  selectResults: DeferredResult[];
  updateResults?: DeferredResult[];
};

type RecordedWrite = Record<string, unknown>;

interface FluentQuery extends PromiseLike<unknown> {
  from(table: unknown): FluentQuery;
  where(condition: unknown): FluentQuery;
  orderBy(...columns: unknown[]): FluentQuery;
  limit(count: number): FluentQuery;
  for(mode: unknown): FluentQuery;
  set(values: RecordedWrite): FluentQuery;
  values(values: RecordedWrite): FluentQuery;
  returning(selection: unknown): FluentQuery;
}

function fluentQuery(result: DeferredResult, onValues?: (values: RecordedWrite) => void): FluentQuery {
  const query: FluentQuery = {
    from: () => query,
    where: () => query,
    orderBy: () => query,
    limit: () => query,
    for: () => query,
    set: () => query,
    values: (values) => {
      onValues?.(values);
      return query;
    },
    returning: () => query,
    then: (onfulfilled, onrejected) => {
      const resolved = typeof result === "function" ? result() : result;
      return Promise.resolve(resolved).then(onfulfilled, onrejected);
    },
  };
  return query;
}

function scriptedAdjudicationDb(scripts: ScriptedTransaction[]) {
  const inserted: RecordedWrite[] = [];
  let updateCount = 0;
  let transactionCount = 0;
  const db = {
    transaction: async (callback: (tx: unknown) => Promise<unknown>) => {
      const script = scripts[transactionCount];
      transactionCount += 1;
      if (!script) throw new Error("Unexpected transaction");
      let selectIndex = 0;
      let updateIndex = 0;
      const tx = {
        select: () => {
          const result = script.selectResults[selectIndex];
          selectIndex += 1;
          if (result === undefined) throw new Error(`Unexpected select ${selectIndex}`);
          return fluentQuery(result);
        },
        update: () => {
          updateCount += 1;
          const result = script.updateResults?.[updateIndex] ?? [];
          updateIndex += 1;
          return fluentQuery(result);
        },
        insert: () => fluentQuery([], (values) => inserted.push(values)),
      };
      return callback(tx);
    },
  } as unknown as Db;
  return {
    db,
    inserted,
    get updateCount() { return updateCount; },
    get transactionCount() { return transactionCount; },
  };
}

const MATCH_ID = "10000000-0000-4000-8000-000000000001";
const HOST_ID = "20000000-0000-4000-8000-000000000001";
const KICKOFF_AT = new Date("2026-08-15T20:00:00Z");
const CLOSED_AT = new Date("2026-08-15T22:00:00Z");

const SQUAD_ID = "60000000-0000-4000-8000-000000000001";
/**
 * The active-squad row the write path now loads. repository.ts refuses a match whose squad is
 * suspended, so every scripted adjudication has to answer that query before it reaches the
 * roster. The script is positional: a missing answer shifts every later result by one, which
 * is how one correct new guard turned into three unrelated-looking failures.
 */
const activeSquadRow = [{ id: SQUAD_ID }];

const matchRow = {
  id: MATCH_ID,
  squadId: SQUAD_ID,
  awaySquadId: null,
  awaySquadAcceptedAt: null,
  hostId: HOST_ID,
  status: "locked",
  createdAt: new Date("2026-08-14T20:00:00Z"),
  cancelledAt: null,
  lockedAt: new Date("2026-08-15T18:00:00Z"),
  kickoffAt: KICKOFF_AT,
  durationMin: 60,
  minPlayers: 2,
  maxPlayers: 12,
  ratingsRevealedAt: null,
};

const absentPlayer = {
  id: "30000000-0000-4000-8000-000000000001",
  userId: "40000000-0000-4000-8000-000000000001",
  rsvp: "in",
  isVerified: true,
  rsvpAt: new Date("2026-08-14T21:00:00Z"),
  checkedInAt: null,
  attendance: "unknown",
};

const checkedPlayer = {
  id: "30000000-0000-4000-8000-000000000002",
  userId: HOST_ID,
  rsvp: "in",
  isVerified: true,
  rsvpAt: new Date("2026-08-14T21:01:00Z"),
  checkedInAt: new Date("2026-08-15T19:55:00Z"),
  attendance: "present",
};

describe("lock attendance snapshot", () => {
  it("round-trips the exact confirmed roster", () => {
    expect(lockedSnapshotPlayerIds(lockSnapshotPayload(["one", "two"]))).toEqual(["one", "two"]);
  });

  it.each([null, {}, { confirmedPlayerIds: ["one", 2] }])("rejects malformed legacy payloads", (payload) => {
    expect(lockedSnapshotPlayerIds(payload)).toBeNull();
  });

  it("marks only snapshotted players who never checked in", () => {
    const checkedInAt = new Date("2026-08-15T20:00:00Z");
    const kickoffAt = new Date("2026-08-15T20:00:00Z");
    expect(selectNoShowCandidates(["absent", "checked", "late-change"], [
      {
        id: "absent", userId: "u1", rsvp: "in", source: "app", checkedInAt: null,
        attendance: "unknown", lastRsvpOutAt: null,
      },
      {
        id: "checked", userId: "u2", rsvp: "in", source: "app", checkedInAt,
        attendance: "present", lastRsvpOutAt: null,
      },
      {
        id: "late-change", userId: "u3", rsvp: "conditional", source: "app", checkedInAt: null,
        attendance: "present", lastRsvpOutAt: null,
      },
      {
        id: "joined-later", userId: "u4", rsvp: "in", source: "app", checkedInAt: null,
        attendance: "unknown", lastRsvpOutAt: null,
      },
    ], kickoffAt)).toEqual(["absent"]);
  });

  /**
   * CB-30 piece 3 — the owner's decision of 2026-08-16.
   *
   * A `host_added` player is verified and `in`, so they land in the lock snapshot and would
   * otherwise be a no-show candidate. Marking one writes to nobody: the row has no `userId`,
   * so reliability — which is keyed on `userId` — cannot see it, and there is no account to
   * contest it, since CV-35's vouching gives the host or a checked-in player a voice rather
   * than the accountless player themselves.
   *
   * **The `web_guest` in this case is the whole point of the test.** It is equally
   * accountless right now, and it must still be marked, because `claimShadowProfiles` can
   * attach it to a real account later by matching its snap handle and
   * `resolvedSnapshotPlayerIds` makes adjudication follow that merge. Excluding by
   * "has no account" instead of by source would silently break that bridge — the broad
   * predicate both agents proposed before anyone read `claimShadowProfiles`.
   */
  it("skips a host-added player but still marks an accountless web guest", () => {
    const kickoffAt = new Date("2026-08-15T20:00:00Z");

    expect(selectNoShowCandidates(["added", "guest", "member"], [
      {
        id: "added", userId: null, rsvp: "in", source: "host_added", checkedInAt: null,
        attendance: "unknown", lastRsvpOutAt: null,
      },
      {
        id: "guest", userId: null, rsvp: "in", source: "web_guest", checkedInAt: null,
        attendance: "unknown", lastRsvpOutAt: null,
      },
      {
        id: "member", userId: "u1", rsvp: "in", source: "app", checkedInAt: null,
        attendance: "unknown", lastRsvpOutAt: null,
      },
    ], kickoffAt)).toEqual(["guest", "member"]);
  });

  it("forgives an out RSVP before reconfirm and marks one at the boundary or later", () => {
    const kickoffAt = new Date("2026-08-15T20:00:00Z");
    const reconfirmAt = dropOutCutoff(kickoffAt);
    const player = {
      userId: "user", rsvp: "out" as const, source: "app" as const, checkedInAt: null,
      attendance: "unknown" as const,
    };
    expect(selectNoShowCandidates(["early", "boundary", "late", "missing", "waitlisted"], [
      { ...player, id: "early", lastRsvpOutAt: new Date(reconfirmAt.getTime() - 1) },
      { ...player, id: "boundary", lastRsvpOutAt: reconfirmAt },
      { ...player, id: "late", lastRsvpOutAt: new Date(reconfirmAt.getTime() + 1) },
      { ...player, id: "missing", lastRsvpOutAt: null },
      { ...player, id: "waitlisted", rsvp: "waitlist", lastRsvpOutAt: null },
    ], kickoffAt)).toEqual(["boundary", "late", "missing"]);
  });

  it("follows a snapshotted guest into the surviving member row after a merge", () => {
    expect(resolvedSnapshotPlayerIds(["shadow", "other"], [
      { shadowPlayerId: "shadow", resolvedPlayerId: "member" },
    ])).toEqual(["member", "other"]);
    expect(resolvedSnapshotPlayerIds(["shadow", "member"], [
      { shadowPlayerId: "shadow", resolvedPlayerId: "member" },
    ])).toEqual(["member"]);
  });
});

describe("no-show adjudication transaction", () => {
  it("reviews a played never-locked match from the confirmed roster at close", async () => {
    const neverLocked = { ...matchRow, status: "filling", lockedAt: null };
    const harness = scriptedAdjudicationDb([{
      selectResults: [
        [neverLocked],
        activeSquadRow,
        [absentPlayer, checkedPlayer],
        [],
        [], // No persisted legacy attendance schedule.
        [],
        [{ hostId: HOST_ID }],
        [checkedPlayer], // Attendance evidence, independent of the lock roster.
        [],
        [absentPlayer, checkedPlayer],
        [],
        [{ hostId: HOST_ID }],
        [{ rsvp: "in", isVerified: true, checkedInAt: checkedPlayer.checkedInAt }],
      ],
      updateResults: [[{ id: absentPlayer.id, userId: absentPlayer.userId }]],
    }]);

    await expect(adjudicateNoShows(harness.db, { matchId: MATCH_ID, now: CLOSED_AT }))
      .resolves.toEqual([absentPlayer.id]);
    expect(harness.inserted).toContainEqual(expect.objectContaining({
      kind: "attendance.close.adjudicated",
      payload: {
        markedPlayerIds: [absentPlayer.id],
        snapshotSource: "confirmed_at_close",
      },
    }));
  });

  it("marks a confirmed absence while leaving a checked-in player alone", async () => {
    const harness = scriptedAdjudicationDb([{
      selectResults: [
        [matchRow],
        activeSquadRow,
        [absentPlayer, checkedPlayer],
        [],
        [], // No persisted legacy attendance schedule.
        [],
        [{ hostId: HOST_ID }],
        [checkedPlayer], // Attendance evidence, independent of the lock roster.
        [{ payload: lockSnapshotPayload([absentPlayer.id, checkedPlayer.id]) }],
        [],
        [absentPlayer, checkedPlayer],
        [],
        [{ hostId: HOST_ID }],
        [{ rsvp: "in", isVerified: true, checkedInAt: checkedPlayer.checkedInAt }],
      ],
      updateResults: [[{ id: absentPlayer.id, userId: absentPlayer.userId }]],
    }]);

    await expect(adjudicateNoShows(harness.db, { matchId: MATCH_ID, now: CLOSED_AT }))
      .resolves.toEqual([absentPlayer.id]);
    expect(harness.transactionCount).toBe(1);
    expect(harness.updateCount).toBe(1);
    expect(harness.inserted).toEqual(expect.arrayContaining([
      expect.objectContaining({
        kind: "attendance.no_show",
        userId: absentPlayer.userId,
        payload: { playerId: absentPlayer.id },
      }),
      expect.objectContaining({
        kind: "attendance.close.adjudicated",
        payload: expect.objectContaining({
          markedPlayerIds: [absentPlayer.id],
          snapshotSource: "locked_and_confirmed_at_close",
        }),
      }),
    ]));
    expect(harness.inserted).not.toEqual(expect.arrayContaining([
      expect.objectContaining({
        kind: "attendance.no_show",
        userId: checkedPlayer.userId,
      }),
    ]));
  });

  it("returns the first result on a repeat without updating or double-adjudicating", async () => {
    const firstCloseEvent = () => harness.inserted.find(
      (event) => event.kind === "attendance.close.adjudicated",
    );
    const normalSelects: DeferredResult[] = [
      [matchRow],
      activeSquadRow,
      [absentPlayer, checkedPlayer],
      [],
      [], // No persisted legacy attendance schedule.
      [],
      [{ hostId: HOST_ID }],
      [checkedPlayer], // Attendance evidence, independent of the lock roster.
      [{ payload: lockSnapshotPayload([absentPlayer.id, checkedPlayer.id]) }],
      [],
      [absentPlayer, checkedPlayer],
      [],
      [{ hostId: HOST_ID }],
      [{ rsvp: "in", isVerified: true, checkedInAt: checkedPlayer.checkedInAt }],
    ];
    const harness = scriptedAdjudicationDb([
      {
        selectResults: normalSelects,
        updateResults: [[{ id: absentPlayer.id, userId: absentPlayer.userId }]],
      },
      {
        selectResults: [
          [matchRow],
          activeSquadRow,
          [absentPlayer, checkedPlayer],
          [],
          [], // The repeat rechecks the same attendance boundary.
          () => {
            const event = firstCloseEvent();
            return event ? [{ kind: event.kind, payload: event.payload }] : [];
          },
        ],
      },
    ]);

    const first = await adjudicateNoShows(harness.db, { matchId: MATCH_ID, now: CLOSED_AT });
    const second = await adjudicateNoShows(harness.db, { matchId: MATCH_ID, now: CLOSED_AT });

    expect(first).toEqual([absentPlayer.id]);
    expect(second).toEqual(first);
    expect(harness.transactionCount).toBe(2);
    expect(harness.updateCount).toBe(1);
    expect(harness.inserted.filter((event) => event.kind === "attendance.no_show")).toHaveLength(1);
    expect(harness.inserted.filter((event) => event.kind === "attendance.close.adjudicated"))
      .toHaveLength(1);
  });

  it("skips a demo-hosted match inside the transaction and records why", async () => {
    const harness = scriptedAdjudicationDb([{
      selectResults: [
        [{ ...matchRow, hostId: DEMO_HOST_ID }],
        activeSquadRow,
        [absentPlayer],
        [],
        [], // No persisted legacy attendance schedule.
        [],
        [{ hostId: DEMO_HOST_ID }],
      ],
    }]);

    await expect(adjudicateNoShows(harness.db, { matchId: MATCH_ID, now: CLOSED_AT }))
      .resolves.toEqual([]);
    expect(harness.transactionCount).toBe(1);
    expect(harness.updateCount).toBe(0);
    expect(harness.inserted).toContainEqual(expect.objectContaining({
      kind: "attendance.close.skipped",
      payload: { reason: "demo_match" },
    }));
  });
});

describe("attendance vouch guard", () => {
  it("reaches a confirmed player who was never recorded (joined after the lock), not an unconfirmed one", () => {
    const base = {
      status: "completed" as const, isHost: true, isSelf: false, isTeammate: true, reporterAttended: true,
      hasVerifiedCheckIn: true, subjectAttendance: "unknown" as const,
    };
    expect(decideVouch({ ...base, subjectConfirmed: true })).toBe("vouch");
    expect(decideVouch({ ...base, subjectConfirmed: false })).toBe("already_resolved");
  });

  it("keeps the host's vouch even without playing or a verified check-in, never for themselves", () => {
    expect(decideVouch({
      status: "completed", isHost: true, isSelf: false, isTeammate: true, reporterAttended: false,
      hasVerifiedCheckIn: false, subjectAttendance: "no_show",
    })).toBe("vouch");
    expect(() => decideVouch({
      status: "completed", isHost: true, isSelf: false, isTeammate: false, reporterAttended: true,
      hasVerifiedCheckIn: true, subjectAttendance: "no_show",
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
    expect(() => decideVouch({
      status: "completed", isHost: true, isSelf: true, isTeammate: true, reporterAttended: true,
      hasVerifiedCheckIn: true, subjectAttendance: "no_show",
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
  });

  it("still requires a verified check-in for a player", () => {
    expect(() => decideVouch({
      status: "completed", isHost: false, isSelf: false, isTeammate: true, reporterAttended: true,
      hasVerifiedCheckIn: false, subjectAttendance: "no_show",
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
  });

  it("allows anyone who took part to forgive a teammate's no-show", () => {
    expect(decideVouch({
      status: "completed", isHost: false, isSelf: false, isTeammate: true, reporterAttended: true,
      hasVerifiedCheckIn: true, subjectAttendance: "no_show",
    })).toBe("vouch");
  });

  it("never allows self-vouching", () => {
    expect(() => decideVouch({
      status: "completed", isHost: false, isSelf: true, isTeammate: true, reporterAttended: true,
      hasVerifiedCheckIn: true, subjectAttendance: "no_show",
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
  });

  it("rejects spectators and closes when ratings settle", () => {
    expect(() => decideVouch({
      status: "completed", isHost: false, isSelf: false, isTeammate: true, reporterAttended: false,
      hasVerifiedCheckIn: true, subjectAttendance: "no_show",
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
    expect(() => decideVouch({
      status: "settled", isHost: false, isSelf: false, isTeammate: true, reporterAttended: true,
      hasVerifiedCheckIn: true, subjectAttendance: "no_show",
    })).toThrowError(expect.objectContaining({ code: "rsvp_closed" }));
  });

  it.each(["draft", "filling", "locked", "at_risk", "live", "cancelled"] as const)(
    "does not open review while the match is %s",
    (status) => {
      expect(() => decideVouch({
        status, isHost: false, isSelf: false, isTeammate: true, reporterAttended: true,
        hasVerifiedCheckIn: true, subjectAttendance: "no_show",
      })).toThrowError(expect.objectContaining({ code: "rsvp_closed" }));
    },
  );

  it("is harmless once someone else already resolved the outcome", () => {
    expect(decideVouch({
      status: "completed", isHost: false, isSelf: false, isTeammate: true, reporterAttended: true,
      hasVerifiedCheckIn: true, subjectAttendance: "present",
    })).toBe("already_resolved");
  });

  it("does not let a bypassed-only match bootstrap attendance repair", () => {
    expect(() => decideVouch({
      status: "completed", isHost: false, isSelf: false, isTeammate: true, reporterAttended: true,
      hasVerifiedCheckIn: false, subjectAttendance: "no_show",
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
  });
});
