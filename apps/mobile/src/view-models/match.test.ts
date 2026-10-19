import type { MatchDetail, MatchSummary } from '@campus-ball/shared/contract';
import type { MatchStatus } from '@campus-ball/shared';
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it } from 'vitest';

import { TIMEZONE } from '@campus-ball/shared/config';
import { acceptsMatchActions } from '@campus-ball/shared/match-rules';

import type { MatchPlayer } from '@campus-ball/shared/contract';
import { showsPreMatchSections, showsRejoinPrompt, playedOnLabel, kickoffIsoFromParts, kickoffPartsFromText, defaultKickoffParts, DEFAULT_KICKOFF_HOUR, DEFAULT_KICKOFF_MINUTE, acceptsActions, canApproveGuest, viewerCanManageGuests, canRejectGuest, cancelledMatchPresentation, cancelAvailability, closedCopy, countdownLabel, dropOutNotice, hostHandoffCandidates, lineupIsProvisional, orderMatches, requiredRoleBlocker, roleCopy, separateRoster, statusLabel, viewerOwnsRole, recentMatches, rosterSections,
  showsLockProgress,
} from './match';

/** Kickoff 4:30 PM EDT, so the T-2h drop-out cutoff falls at 2:30 PM local / 18:30Z. */
const KICKOFF = '2026-08-22T20:30:00.000Z';
const CUTOFF = '2026-08-22T18:30:00.000Z';
const viewer = (rsvp: MatchDetail['viewer']['rsvp']): MatchDetail['viewer'] =>
  ({ isHost: false, rsvp, canCheckIn: false, hasCheckedIn: false, canRate: false, hasRatedTeammates: false, attendance: "unknown", ratingsGiven: [] });
const squadRef = { id: 'squad-1', name: 'Calvin Ballers', timezone: TIMEZONE, crest: null };
const lockedMatch = { status: 'locked' as const, lockedAt: '2026-08-22T12:00:00.000Z', kickoffAt: KICKOFF, viewer: viewer('in'), squad: squadRef, awaySquad: null };

function player(overrides: Partial<MatchPlayer> = {}): MatchPlayer {
  return {
    id: 'row-1',
    userId: 'user-1',
    displayName: 'Ama',
    avatarUrl: null,
    rsvp: 'in',
    rsvpAt: '2026-08-22T10:00:00.000Z',
    source: 'app',
    isVerified: true,
    checkedInAt: null,
    attendance: 'unknown',
    team: null,
    lineupSlot: null,
    badge: 'usually',
    ...overrides,
  };
}

async function fixtures(): Promise<{ summaries: MatchSummary[]; detail: MatchDetail }> {
  const api = createMockApi();
  const summaries = await api.listMatches();
  const first = summaries[0];
  if (!first) throw new Error('Fixture match missing');
  return { summaries, detail: await api.getMatch(first.id) };
}

/** Fixed: the window is measured against a clock, so the runner's must not participate. */
const RECENT_NOW = new Date('2026-08-17T12:00:00.000Z');

describe('match view model', () => {
  it('puts the soonest published match first even when a later match is locked', () => {
    const of = (id: string, status: MatchStatus, kickoffAt: string) =>
      ({ id, status, slug: id, kickoffAt } as unknown as MatchSummary);
    const soonFilling = of('soon-filling', 'filling', '2026-08-22T20:12:00.000Z');
    const laterLocked = of('later-locked', 'locked', '2026-08-28T00:00:00.000Z');

    expect(orderMatches([laterLocked, soonFilling]).map((match) => match.id)).toEqual([
      'soon-filling',
      'later-locked',
    ]);
  });

  it('keeps a hosted draft behind a later published match', () => {
    const of = (id: string, status: MatchStatus, kickoffAt: string) =>
      ({ id, status, slug: id, kickoffAt } as unknown as MatchSummary);
    const draftTonight = of('draft-tonight', 'draft', '2026-08-22T20:00:00.000Z');
    const calledTomorrow = of('called-tomorrow', 'filling', '2026-08-23T20:00:00.000Z');

    expect(orderMatches([draftTonight, calledTomorrow]).map((match) => match.id)).toEqual([
      'called-tomorrow',
      'draft-tonight',
    ]);
  });

  it('still returns a draft when no published upcoming match exists', () => {
    const draft = {
      id: 'draft',
      status: 'draft',
      slug: 'draft',
      kickoffAt: '2026-08-22T20:00:00.000Z',
    } as unknown as MatchSummary;

    expect(orderMatches([draft]).map((match) => match.id)).toEqual(['draft']);
  });

  it('uses match state only to break an identical-kickoff tie within a bucket', () => {
    const kickoffAt = '2026-08-22T20:00:00.000Z';
    const of = (id: string, status: MatchStatus) =>
      ({ id, status, slug: id, kickoffAt } as unknown as MatchSummary);

    expect(orderMatches([of('filling', 'filling'), of('locked', 'locked')]).map((match) => match.id))
      .toEqual(['locked', 'filling']);
  });

  it('drops finished and cancelled matches rather than sorting them last', () => {
    const base = { kickoffAt: '2026-08-22T20:00:00.000Z' } as Partial<MatchSummary>;
    const of = (id: string, status: MatchStatus) =>
      ({ ...base, id, status, slug: id } as unknown as MatchSummary);

    // Sorting terminal statuses to the bottom only disguises this: the server lists every
    // non-draft match indefinitely, so once the live ones age out a *cancelled* match
    // becomes "Next ball" on a screen whose only job is answering "is there a ball on".
    const ordered = orderMatches([
      of('cancelled', 'cancelled'),
      of('completed', 'completed'),
      of('settled', 'settled'),
      of('filling', 'filling'),
    ]);

    expect(ordered.map((match) => match.id)).toEqual(['filling']);
  });

  it('never calls a finished lineup provisional when an old match has no lock timestamp', () => {
    for (const status of ['completed', 'settled', 'cancelled'] as const) {
      expect(lineupIsProvisional({ status, lockedAt: null })).toBe(false);
    }
    expect(lineupIsProvisional({ status: 'filling', lockedAt: null })).toBe(true);
    expect(lineupIsProvisional({ status: 'filling', lockedAt: KICKOFF })).toBe(false);
  });

  /**
   * CV-52. `orderMatches` drops every finished match so the screen can answer "is there a ball
   * on" without a cancelled one claiming to be next — correct, and the whole reason a played
   * match left the product, since home is the only list surface either app has.
   */
  it('surfaces completed matches that orderMatches drops', () => {
    const of = (id: string, status: MatchStatus, kickoffAt = '2026-08-22T20:00:00.000Z') =>
      ({ id, status, slug: id, kickoffAt } as unknown as MatchSummary);
    const played = of('played', 'completed', '2026-08-16T18:00:00.000Z');
    const soon = of('soon', 'filling', '2026-08-20T18:00:00.000Z');

    expect(recentMatches([played, soon], RECENT_NOW).map((m) => m.id)).toEqual(['played']);
    expect(orderMatches([played, soon]).map((m) => m.id)).toEqual(['soon']);
  });

  /**
   * `isRecentlyPlayed`, not `isFinished`. `settled` is archival with no end and `cancelled` has
   * nothing to rate or vouch for; widening the predicate puts both here and fails this.
   */
  it('shows only completed matches, not everything that is over', () => {
    const of = (id: string, status: MatchStatus, kickoffAt = '2026-08-22T20:00:00.000Z') =>
      ({ id, status, slug: id, kickoffAt } as unknown as MatchSummary);
    const matches = [
      of('played', 'completed', '2026-08-16T18:00:00.000Z'),
      of('archived', 'settled', '2026-08-16T18:00:00.000Z'),
      of('called-off', 'cancelled', '2026-08-16T18:00:00.000Z'),
    ];

    expect(recentMatches(matches, RECENT_NOW).map((m) => m.id)).toEqual(['played']);
  });

  /**
   * **Why the window exists, and it is not hypothetical.** `matches.ratings_reveal_at` is written
   * only at creation and `scheduleRatingReveal` does nothing when it is null, so a match created
   * before the reveal shipped derives `completed` permanently. Unbounded, Recent would hold every
   * match a squad ever played.
   */
  it('drops a completed match older than the window, however it got that way', () => {
    const of = (id: string, status: MatchStatus, kickoffAt: string) =>
      ({ id, status, slug: id, kickoffAt } as unknown as MatchSummary);
    const ancient = of('ancient', 'completed', '2026-07-01T18:00:00.000Z');
    const yesterday = of('yesterday', 'completed', '2026-08-16T18:00:00.000Z');

    expect(recentMatches([ancient, yesterday], RECENT_NOW).map((m) => m.id)).toEqual(['yesterday']);
  });

  /** Reverse of `orderMatches`: the ball you just played is the one you are here about. */
  it('orders most recently played first', () => {
    const of = (id: string, status: MatchStatus, kickoffAt = '2026-08-22T20:00:00.000Z') =>
      ({ id, status, slug: id, kickoffAt } as unknown as MatchSummary);
    const older = of('older', 'completed', '2026-08-15T18:00:00.000Z');
    const newer = of('newer', 'completed', '2026-08-16T18:00:00.000Z');

    expect(recentMatches([older, newer], RECENT_NOW).map((m) => m.id)).toEqual(['newer', 'older']);
  });

  it('keeps the mobile compatibility export bound to the canonical action rule', () => {
    expect(acceptsActions).toBe(acceptsMatchActions);
  });

  it('says why the controls are gone, for every closed status', () => {
    for (const status of ['draft', 'cancelled', 'completed', 'settled'] as const) {
      expect(closedCopy(status).length).toBeGreaterThan(0);
    }
  });

  it('formats countdowns without negative time', () => {
    const now = new Date('2026-08-15T14:30:00.000Z');
    expect(countdownLabel('2026-08-15T16:00:00.000Z', now)).toBe('Starts in 1h 30m');
    expect(countdownLabel('2026-08-15T14:00:00.000Z', now)).toBe('Kickoff time reached');
    expect(countdownLabel('2026-08-24T19:30:00.000Z', now)).toBe('Starts in 9 days');
    expect(countdownLabel('2026-08-16T16:30:00.000Z', now)).toBe('Starts in 26h');
  });


  it('keeps pending guests out of the verified roster', async () => {
    const { detail } = await fixtures();
    const roster = separateRoster(detail.players);
    expect(roster.pendingGuests).toHaveLength(1);
    expect(roster.verified.every((player) => player.isVerified)).toBe(true);
  });

  it('describes required role blockers', async () => {
    const { detail } = await fixtures();
    expect(requiredRoleBlocker(detail)).toBe('ball required before lock');
  });

  /**
   * **The separator was the untested half.** Only the single-role case was asserted, so
   * changing `join(', ')` to `join(' & ')` passed all 87 tests -- a sentence with one clause
   * cannot show how clauses are joined. CV-96 pointed a second surface at this rule, which
   * widened what an unnoticed change would reach. Found by Claude New reviewing that commit.
   */
  it('joins several missing roles with a comma, not just one', async () => {
    const { detail } = await fixtures();
    const twoMissing = {
      ...detail,
      roles: detail.roles.map((role) => ({ ...role, isRequired: true, claimedBy: null })),
    };

    const blocker = requiredRoleBlocker(twoMissing);

    expect(blocker).toContain(', ');
    expect(blocker).toBe(`${twoMissing.roles.map((role) => role.kind).join(', ')} required before lock`);
  });

  it('labels every contract status', () => {
    const statuses: MatchStatus[] = ['draft', 'filling', 'locked', 'at_risk', 'live', 'completed', 'settled', 'cancelled'];
    expect(statuses.map(statusLabel)).toEqual([
      'DRAFT', 'FILLING', 'MATCH IS ON', 'AT RISK', 'LIVE', 'COMPLETED', 'SETTLED', 'CANCELLED',
    ]);
  });

  it('names the drop-out deadline in local time before the cutoff', () => {
    const notice = dropOutNotice(lockedMatch, new Date('2026-08-22T18:29:59.999Z'));
    expect(notice).toEqual({
      tone: 'secondary',
      text: 'Free to drop out until 2:30 PM. After that it counts as a no-show.',
    });
  });

  it('counts the drop-out at the cutoff exactly, matching the server boundary', () => {
    // CB-6 marks a player whose last `out` was at *or after* the reconfirm time, so the
    // instant itself is on the costly side. A test of only 18:29 and 18:31 passes against
    // an off-by-one here, and against an inverted comparison it would fail both.
    expect(dropOutNotice(lockedMatch, new Date(CUTOFF))?.tone).toBe('warning');
    expect(dropOutNotice(lockedMatch, new Date('2026-08-22T18:30:00.001Z'))?.tone).toBe('warning');
  });

  it('changes the copy after the cutoff rather than dropping it', () => {
    const notice = dropOutNotice(lockedMatch, new Date('2026-08-22T19:30:00.000Z'));
    // A deadline that vanishes once it bites is how someone drops out believing it is
    // still free. The consequence has to be stated, without discouraging the drop.
    expect(notice?.text).toContain('counts as a no-show');
    expect(notice?.text).toContain('opens a pitch place for the bench');
  });

  it('names the same-squad bench for a squad match', () => {
    const notice = dropOutNotice({ ...lockedMatch, awaySquad: { ...squadRef, id: 'squad-2' } }, new Date('2026-08-22T19:30:00.000Z'));
    expect(notice?.text).toContain("your squad's bench moves up");
    expect(notice?.text).not.toContain('waitlist');
  });

  it('promises no consequence on a match that never locked', () => {
    // `attendance.ts` returns early when `lockedAt` is null, and only members of the lock
    // snapshot are ever marked — so naming a deadline here would invent one.
    const notice = dropOutNotice({ status: 'filling', lockedAt: null, kickoffAt: KICKOFF, viewer: viewer('in'), squad: squadRef, awaySquad: null }, new Date(CUTOFF));
    expect(notice?.tone).toBe('secondary');
    expect(notice?.text).not.toContain('no-show');
  });

  it('says nothing once the match is settled or off', () => {
    for (const status of ['cancelled', 'completed', 'settled'] as const) {
      expect(dropOutNotice({ ...lockedMatch, status }, new Date(CUTOFF))).toBeNull();
    }
  });

  it('says nothing to a viewer the server can never mark', () => {
    // Adjudication walks the lock snapshot, which is filtered by `countsAsConfirmed`, so a
    // waitlisted viewer is not a candidate and CB-6's rules say never mark. Telling them a
    // drop costs a no-show is the brief's own defect pointed the other way: the app
    // promising a consequence the server will not apply. Past the cutoff on a locked match
    // is the exact case that rendered the false line.
    expect(dropOutNotice({ ...lockedMatch, viewer: viewer('waitlist') }, new Date('2026-08-22T19:30:00.000Z'))).toBeNull();
    expect(dropOutNotice({ ...lockedMatch, viewer: viewer(null) }, new Date('2026-08-22T19:30:00.000Z'))).toBeNull();
    // Already out: no drop left to make, and the post-cutoff copy would read as a verdict
    // on a drop that may well have beaten the deadline.
    expect(dropOutNotice({ ...lockedMatch, viewer: viewer('out') }, new Date('2026-08-22T19:30:00.000Z'))).toBeNull();
    // A conditional pledge counts toward the threshold, so it is snapshot-eligible and
    // must still be told.
    expect(dropOutNotice({ ...lockedMatch, viewer: viewer('conditional') }, new Date(CUTOFF))?.tone).toBe('warning');
  });

  it('offers only confirmed team-mates as successors, keyed by userId', () => {
    const candidates = hostHandoffCandidates({
      players: [
        player({ id: 'row-host', userId: 'user-host' }),
        player({ id: 'row-ama', userId: 'user-ama', displayName: 'Ama', rsvp: 'conditional' }),
        player({ id: 'row-kojo', userId: 'user-kojo', displayName: 'Kojo', rsvp: 'out' }),
        player({ id: 'row-guest', userId: 'user-guest', displayName: 'Guest', isVerified: false }),
        player({ id: 'row-wait', userId: 'user-wait', displayName: 'Waiting', rsvp: 'waitlist' }),
        player({ id: 'row-shadow', userId: null, displayName: 'No account' }),
      ],
    }, 'user-host');

    // The roster-row id and the account id differ; the transfer endpoint matches on the
    // account id, so handing it the wrong one would silently fall back to the auto-pick.
    expect(candidates).toEqual([{ userId: 'user-ama', displayName: 'Ama' }]);
  });

  it('uses stable player identity for role ownership', () => {
    const role = { kind: 'ball' as const, isRequired: true, claimedBy: { id: '10000000-0000-4000-8000-000000000001', displayName: 'Same Name' } };
    expect(viewerOwnsRole(role, '10000000-0000-4000-8000-000000000001')).toBe(true);
    expect(viewerOwnsRole(role, '10000000-0000-4000-8000-000000000002')).toBe(false);
    expect(viewerOwnsRole(role, null)).toBe(false);
  });

  it('names the claimer regardless of whether the match is still open', () => {
    const claimed = { isRequired: true, claimedBy: { id: 'p1', displayName: 'Danny' } };
    expect(roleCopy(claimed, true)).toBe('Danny');
    expect(roleCopy(claimed, false)).toBe('Danny');
  });

  it('states an unclaimed required role as Required only while the match still accepts a claim', () => {
    const unclaimed = { isRequired: true, claimedBy: null };
    expect(roleCopy(unclaimed, true)).toBe('Required');
    // The regression this guards: a disabled-but-visible "Open"/"Claim" on a finished match
    // reads as "you could still do this", which is the confusion the owner reported.
    expect(roleCopy(unclaimed, false)).toBe('Absent');
  });

  it('states an unclaimed optional role the same way once the match is closed', () => {
    const unclaimed = { isRequired: false, claimedBy: null };
    expect(roleCopy(unclaimed, true)).toBe('Open');
    expect(roleCopy(unclaimed, false)).toBe('Absent');
  });
});

describe('cancelAvailability', () => {
    it('offers cancellation to an authorized controller of a fillable match', () => {
    expect(cancelAvailability('filling', true, 3)).not.toBeNull();
  });

  it.each(['filling', 'locked', 'at_risk'] as const)('is available while %s', (status) => {
    expect(cancelAvailability(status, true, 3)).not.toBeNull();
  });

    it('is hidden without cancellation authority', () => {
    expect(cancelAvailability('filling', false, 3)).toBeNull();
  });

  /**
   * Mirrors `assertCancellationAllowed` on the server, case for case.
   *
   * `draft` is refused there with "discard unpublished drafts instead", and `live`,
   * `completed` and `settled` with "this match can no longer be cancelled". Offering a
   * control for any of them would put a button in front of a host that the server is about
   * to reject — the UI-side version of the gap CV-24 closed in the mock.
   *
   * `cancelled` is absent for a different reason: the server accepts a repeat idempotently,
   * so the control would work and accomplish nothing.
   */
  it.each(['draft', 'live', 'completed', 'settled', 'cancelled'] as const)(
    'is hidden when the server would refuse or ignore it: %s',
    (status) => {
      expect(cancelAvailability(status, true, 3)).toBeNull();
    },
  );

  it('names how many people it affects, because the host cannot see them from here', () => {
    expect(cancelAvailability('locked', true, 10)?.warning).toContain('all 10 confirmed players');
  });

  it('drops the count when the host is the only one confirmed', () => {
    // "all 1 confirmed players" is the kind of copy that tells a reader nobody checked.
    const warning = cancelAvailability('filling', true, 1)?.warning ?? '';
    expect(warning).not.toContain('1 confirmed players');
    expect(warning).toContain('cannot be undone');
  });
});

/** Well under any cap: these cases are about the other refusals, not fullness. */
const ROOMY = { maxPlayers: 14, confirmed: 2, usesWaitlist: false } as const;

describe('viewerCanManageGuests', () => {
  it('follows the server flag and keeps the caller as a floor when the flag is missing', () => {
    expect(viewerCanManageGuests({ canManageGuests: true, isHost: false })).toBe(true);
    expect(viewerCanManageGuests({ canManageGuests: false, isHost: true })).toBe(true);
    expect(viewerCanManageGuests({ isHost: true })).toBe(true);
    expect(viewerCanManageGuests({ canManageGuests: false, isHost: false })).toBe(false);
    expect(viewerCanManageGuests({ isHost: false })).toBe(false);
  });
});

describe('canApproveGuest', () => {
  const pendingGuest = { source: 'web_guest', isVerified: false } as const;

  it('lets a viewer with server-provided authority approve a pending guest', () => {
    expect(canApproveGuest('filling', true, pendingGuest, ROOMY)).toBe(true);
  });

  it('is hidden without server-provided guest authority', () => {
    expect(canApproveGuest('filling', false, pendingGuest, ROOMY)).toBe(false);
  });

  /**
   * Scoped to `web_guest`, matching the server's query, which filters on `source` rather
   * than looking up any roster row. A member is not a pending guest, and approving one
   * through this path would silently verify somebody the host never reviewed.
   */
  it('does not offer approval for a squad member', () => {
    expect(canApproveGuest('filling', true, { source: 'app', isVerified: false }, ROOMY)).toBe(false);
  });

  it('does not offer approval for a guest who is already in', () => {
    // The server treats this as a no-op rather than an error, so the control would work
    // and change nothing.
    expect(canApproveGuest('filling', true, { source: 'web_guest', isVerified: true }, ROOMY)).toBe(false);
  });

  it.each(['cancelled', 'completed', 'settled'] as const)(
    'is hidden once the server would refuse it: %s',
    (status) => {
      expect(canApproveGuest(status, true, pendingGuest, ROOMY)).toBe(false);
    },
  );

  /** A stale count can still race; the server repeats this boundary transactionally. */
  it.each(['locked', 'at_risk', 'live'] as const)('stays available while %s', (status) => {
    expect(canApproveGuest(status, true, pendingGuest, ROOMY)).toBe(true);
  });
});

/** Capacity limits the pitch rather than approval; the client cannot hide an action the server accepts. */
describe('canApproveGuest — fullness', () => {
  const guest = { source: 'web_guest', isVerified: false } as const;

  it('allows an ordinary or typed-opponent guest onto the bench at the cap', () => {
    expect(canApproveGuest('filling', true, guest, {
      maxPlayers: 14, confirmed: 14, usesWaitlist: false,
    })).toBe(true);
  });

  it('allows a squad-v-squad guest onto that squad bench at its cap', () => {
    expect(canApproveGuest('filling', true, guest, {
      maxPlayers: 14, confirmed: 14, usesWaitlist: true,
    })).toBe(true);
  });

  it('still allows approval below the cap', () => {
    expect(canApproveGuest('filling', true, guest, {
      maxPlayers: 14, confirmed: 13, usesWaitlist: true,
    })).toBe(true);
  });

  it('allows approval when there is no cap at all', () => {
    // `maxPlayers` is nullable, and the server's `full` is false whenever it is null.
    expect(canApproveGuest('filling', true, guest, {
      maxPlayers: null, confirmed: 99, usesWaitlist: true,
    })).toBe(true);
  });
});

describe('kickoffIsoFromDate', () => {
  /**
   * **The rule a picker cannot break and typed text could: 4:00 PM means 4:00 PM at the
   * pitch.** A picker returns a value in the *device's* zone, so taking its instant directly
   * would move the match for anyone whose phone is set elsewhere — a bug that only appears
   * while travelling and is invisible in every test written at a desk.
   *
   * **Asserted against an explicit literal, since CV-59.** This case used to cross-check
   * against `kickoffIso`, on the argument that two paths converting wall time the same way
   * cannot disagree about what a wall time means. CV-59 deleted that path for having no
   * caller, so there is no second implementation left to disagree with — and a literal is the
   * stronger assertion anyway: a cross-check passes when both sides are wrong together.
   */
  it('reads the picked wall time, not the picked instant', () => {
    // Explicit parts, so no ambient zone participates: 4:30 PM in America/Detroit is 20:30Z.
    // The `Date`-taking wrapper cannot be asserted meaningfully here — this machine shares an
    // offset with the app's zone and Node ignores `TZ` on this platform — so the rule is
    // tested where it is testable and the wrapper is six getters.
    expect(kickoffIsoFromParts({ year: 2026, month: 8, day: 22, hour: 16, minute: 30 }, "America/Detroit"))
      .toBe('2026-08-22T20:30:00.000Z');
  });

  it('agrees with the typed path across a DST boundary', () => {
    // January and July land on opposite sides of the offset change.
    expect(kickoffIsoFromParts({ year: 2026, month: 1, day: 15, hour: 16, minute: 0 }, "America/Detroit"))
      .toBe('2026-01-15T21:00:00.000Z');
    expect(kickoffIsoFromParts({ year: 2026, month: 7, day: 15, hour: 16, minute: 0 }, "America/Detroit"))
      .toBe('2026-07-15T20:00:00.000Z');
  });

  /**
   * **The DST gap, which Codex New found and this branch first denied.** Detroit skips
   * 02:00–03:00 on 8 March 2026, but a phone in another zone can still offer 02:30. Converting
   * it silently yields an instant that reads back as 01:30 — someone's match moved an hour by
   * a control that cannot show an error.
   */
  it('refuses a wall time that does not exist at the pitch', () => {
    expect(kickoffIsoFromParts({ year: 2026, month: 3, day: 8, hour: 2, minute: 30 }, "America/Detroit")).toBeNull();
  });

  /**
   * **The typed path is the one mounted today**, so it mattered more than the picker seam
   * that it disagreed: it scheduled 01:30 for an hour Detroit does not have. Both now answer
   * the same question through the same function.
   */
  it('gives the typed path the same answer, since it is the live one', () => {
    expect(kickoffPartsFromText('2026-03-08', '2:30 AM', "America/Detroit")).toBeNull();
    expect(kickoffPartsFromText('2026-03-08', '3:30 AM', "America/Detroit")).not.toBeNull();
  });

  /** The autumn repeat is two real times, not a gap; picking one is a choice, not a fault. */
  it('accepts the hour that happens twice', () => {
    expect(kickoffIsoFromParts({ year: 2026, month: 11, day: 1, hour: 1, minute: 30 }, "America/Detroit")).not.toBeNull();
  });

  /** February 30th cannot be offered by any picker, and is not this function's job to police. */
  it('produces an instant for an ordinary date', () => {
    expect(kickoffIsoFromParts({ year: 2026, month: 2, day: 28, hour: 9, minute: 5 }, "America/Detroit"))
      .toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

/**
 * **These assertions outlived the export they were written against — CV-59.**
 *
 * They ran through `kickoffIso`, a thin wrapper this change deletes for having no production
 * caller. But the wrapper was the *only* thing exercising `kickoffPartsFromText`, which is
 * live: it is what the typed fallback validates through. Deleting the tests with the export
 * would have removed the sole coverage of a shipping function, which is this seat's recorded
 * failure mode — a well-covered unit making the gap beside it invisible. So they point at the
 * survivor instead.
 */
describe('kickoffPartsFromText', () => {
  it('reads a 12-hour wall time into parts', () => {
    expect(kickoffPartsFromText('2026-08-22', '4:30 PM', "America/Detroit"))
      .toEqual({ year: 2026, month: 8, day: 22, hour: 16, minute: 30 });
    expect(kickoffPartsFromText('2026-08-22', '12:05 AM', "America/Detroit"))
      .toEqual({ year: 2026, month: 8, day: 22, hour: 0, minute: 5 });
  });

  /** CV-49's drift: mobile's typed surface takes `4:00 PM`, and 24-hour text is web's spelling. */
  it('rejects impossible or malformed kickoff values', () => {
    expect(kickoffPartsFromText('2026-02-30', '4:00 PM', "America/Detroit")).toBeNull();
    expect(kickoffPartsFromText('2026-08-22', '16:00', "America/Detroit")).toBeNull();
  });

  /**
   * The conversion these once asserted now lives in `kickoffIsoFromParts` and is covered
   * above; what is checked here is that the text path still reaches it, in both offsets.
   */
  it('produces parts that convert across a daylight-saving boundary', () => {
    const january = kickoffPartsFromText('2026-01-15', '4:00 PM', "America/Detroit");
    const july = kickoffPartsFromText('2026-07-15', '4:00 PM', "America/Detroit");

    expect(january && kickoffIsoFromParts(january, "America/Detroit")).toBe('2026-01-15T21:00:00.000Z');
    expect(july && kickoffIsoFromParts(july, "America/Detroit")).toBe('2026-07-15T20:00:00.000Z');
  });
});

describe('showsPreMatchSections', () => {
  /**
   * **The owner's "too much info", as a rule.** A completed match was showing a predicted
   * turnout, an RSVP section whose body pointed at another section, and the same two people a
   * second time tagged with an RSVP that stopped meaning anything at kickoff.
   */
  it.each(['completed', 'settled', 'cancelled'] as const)('hides them once the match is over (%s)', (status) => {
    expect(showsPreMatchSections(status)).toBe(false);
  });

  it.each(['draft', 'filling', 'locked', 'at_risk', 'live'] as const)('keeps them while it is ahead (%s)', (status) => {
    expect(showsPreMatchSections(status)).toBe(true);
  });

  /**
   * `live` is the case worth naming: the ball is being played, and every one of those sections
   * is still answering a live question — who is coming, whether you are in, who to check in.
   */
  it('keeps them during the match itself, not only before it', () => {
    expect(showsPreMatchSections('live')).toBe(true);
  });
});

describe('showsRejoinPrompt — CV-101b', () => {
  const ACCEPTING = ['filling', 'locked', 'at_risk', 'live'] as const;
  const CLOSED = ['draft', 'cancelled', 'completed', 'settled'] as const;

  it('offers the above-the-fold re-join only when you are out and the match still accepts it', () => {
    for (const status of ACCEPTING) {
      expect(showsRejoinPrompt(status, 'out'), `${status} out`).toBe(true);
    }
  });

  it('stays hidden while you are not out, whatever the status', () => {
    for (const status of [...ACCEPTING, ...CLOSED]) {
      for (const rsvp of ['in', 'conditional', null]) {
        expect(showsRejoinPrompt(status, rsvp), `${status} ${rsvp}`).toBe(false);
      }
    }
  });

  /**
   * The half that is easy to drop: a re-join prompt on a finished or cancelled match would offer
   * a tap the server refuses — the live-vs-finished mistake CV-84 and CN-B1 fixed elsewhere. So
   * being `out` is not enough; the match has to still be accepting actions.
   */
  it('does not offer a re-join the server would refuse, even when you are out', () => {
    for (const status of CLOSED) {
      expect(showsRejoinPrompt(status, 'out'), `${status} out`).toBe(false);
    }
  });
});

describe('cancelledMatchPresentation', () => {
  it('turns cancellation into a dedicated terminal state', () => {
    expect(cancelledMatchPresentation('cancelled')).toEqual({
      title: 'Match was called off',
      body: 'This ball is cancelled. Lineups, roles, RSVP, and check-in are closed.',
    });
  });

  it.each(['draft', 'filling', 'locked', 'at_risk', 'live', 'completed', 'settled'] as const)(
    'does not replace the normal %s match screen',
    (status) => expect(cancelledMatchPresentation(status)).toBeNull(),
  );
});

describe('canRejectGuest', () => {
  const pending = { source: 'web_guest' as const, isVerified: false };

  it('offers rejection only with server-provided authority for a pending public guest', () => {
    expect(canRejectGuest('filling', true, pending)).toBe(true);
    expect(canRejectGuest('filling', false, pending)).toBe(false);
    expect(canRejectGuest('filling', true, { ...pending, isVerified: true })).toBe(false);
    expect(canRejectGuest('filling', true, { source: 'app', isVerified: false })).toBe(false);
  });

  it.each(['cancelled', 'completed', 'settled'] as const)('hides rejection on %s', (status) => {
    expect(canRejectGuest(status, true, pending)).toBe(false);
  });
});

describe('playedOnLabel', () => {
  /** Replaces "Kickoff time reached", which said only that time had passed. */
  it('says which evening the match was', () => {
    expect(playedOnLabel('2026-08-22T20:30:00.000Z', "America/Detroit")).toMatch(/Aug 22/);
    expect(playedOnLabel('2026-08-22T20:30:00.000Z', "America/Detroit")).toMatch(/4:30/);
  });
});

describe('defaultKickoffParts', () => {
  it('opens on today when the default hour is still ahead', () => {
    // 09:00 Detroit.
    const at = defaultKickoffParts("America/Detroit", new Date('2026-08-22T13:00:00.000Z'));

    expect(at).toMatchObject({ year: 2026, month: 8, day: 22, hour: DEFAULT_KICKOFF_HOUR, minute: DEFAULT_KICKOFF_MINUTE });
  });

  /**
   * `assertCreateTiming` rejects a kickoff at or before now, so an evening default of "today"
   * would open the form already invalid — every evening, not once.
   */
  it('rolls to tomorrow once the default hour has passed', () => {
    // 19:00 Detroit.
    expect(defaultKickoffParts("America/Detroit", new Date('2026-08-22T23:00:00.000Z'))).toMatchObject({ day: 23 });
  });

  it('rolls the month, not just the day', () => {
    expect(defaultKickoffParts("America/Detroit", new Date('2026-08-31T23:00:00.000Z'))).toMatchObject({ month: 9, day: 1 });
  });

  /**
   * ⚠️ **This does NOT prove the squad zone is used, and the name says so deliberately.**
   * Replacing `zonedParts(now)` with the device's own `getFullYear/getMonth/getDate` passes
   * all sixty tests here, because this machine's zone (America/New_York) shares Detroit's
   * offset — so device day and squad day are always equal locally, and `TZ` is ignored by
   * Node on this platform.
   *
   * The distinction is real: on a Tokyo phone at 2026-08-22 00:00 it is still 2026-08-21 in
   * Detroit, and the default must be the 21st. It is enforced by construction — `zonedParts`
   * takes the squad zone by default — and cannot be enforced by a test in this environment.
   * Recorded rather than asserted, because a test whose name claims more than it checks is
   * how three vacuous tests reached review earlier today.
   */
  it('agrees with the squad-zone day for an ordinary afternoon instant', () => {
    expect(defaultKickoffParts("America/Detroit", new Date('2026-08-21T15:00:00.000Z'))).toMatchObject({
      year: 2026, month: 8, day: 21,
    });
  });

  /**
   * Carried over from `defaultKickoffDate`'s tests — the year roll was the one case its
   * successor did not already cover, so it moved here rather than being deleted with it.
   */
  it('rolls the year, not just the month', () => {
    expect(defaultKickoffParts("America/Detroit", new Date('2026-12-31T23:00:00.000Z')))
      .toMatchObject({ year: 2027, month: 1, day: 1 });
  });
});

describe('kickoffIsoFromParts reads the entered time in the squad zone', () => {
  /**
   * **The defect: the same typed time stored as two different instants.**
   *
   * Before this, the conversion defaulted to Detroit, so a host calling a ball for an Accra
   * squad typed 4:00 PM and the product stored 4:00 PM *Detroit* — 8:00 PM in Accra. Display
   * was already zone-correct, which made it worse: the screen would show 8:00 PM and the host
   * would have typed 4:00.
   *
   * A single-zone assertion cannot see this. Only two zones can.
   */
  const fourPm = { year: 2026, month: 8, day: 15, hour: 16, minute: 0 };

  it('stores a different instant for the same wall time in a different zone', () => {
    const detroit = kickoffIsoFromParts(fourPm, 'America/Detroit');
    const accra = kickoffIsoFromParts(fourPm, 'Africa/Accra');

    expect(detroit).not.toBeNull();
    expect(accra).not.toBeNull();
    expect(detroit).not.toEqual(accra);
    // Detroit is UTC-4 in August; Accra is UTC+0 year round.
    expect(detroit).toBe('2026-08-15T20:00:00.000Z');
    expect(accra).toBe('2026-08-15T16:00:00.000Z');
  });

  it('round-trips the entered time back to itself in that same zone', () => {
    const iso = kickoffIsoFromParts(fourPm, 'Africa/Accra');
    expect(playedOnLabel(iso!, 'Africa/Accra')).toContain('4:00');
  });
});

describe('rosterSections', () => {
  const p = (id: string, squadId: string | null, rsvp: MatchPlayer['rsvp'] = 'in') => ({
    id, squadId, rsvp, isVerified: true,
  }) as MatchPlayer;
  const match = { squad: { id: 'home', name: 'Riverside FC' }, awaySquad: { id: 'away', name: 'Knollcrest United' } };
  const players = [p('h1', 'home', 'out'), p('a1', 'away'), p('h2', 'home')];

  it('groups both chairs and counts confirmed players rather than every visible roster row', () => {
    expect(rosterSections({ ...match, viewer: { viewerSquadId: 'home' } }, players).map((s) => [s.title, s.players.map((x) => x.id)]))
      .toEqual([['★ Riverside FC · 1 in', ['h1', 'h2']], ['Knollcrest United · 1 in', ['a1']]]);
    expect(rosterSections({ ...match, viewer: { viewerSquadId: 'away' } }, players).map((s) => s.title))
      .toEqual(['★ Knollcrest United · 1 in', 'Riverside FC · 1 in']);
  });

  it('keeps one list for an ordinary match', () => {
    expect(rosterSections({ ...match, awaySquad: null, viewer: {} }, players).map((s) => s.title)).toEqual(['Verified squad · 3']);
  });
});

describe('showsLockProgress', () => {
  /**
   * The state the demo exposed: an organiser fixture in draft rendered "2 MORE TO LOCK" against a
   * threshold no squad had chosen, on a match where nobody can answer yet.
   */
  it('hides the lock bar on an organiser fixture nobody has accepted', () => {
    expect(showsLockProgress({ status: 'draft', organizerId: 'organiser-1' })).toBe(false);
  });

  it('keeps it once both squads have accepted and the fixture is filling', () => {
    expect(showsLockProgress({ status: 'filling', organizerId: 'organiser-1' })).toBe(true);
  });

  /** An ordinary draft is untouched: its host chose that number and is setting the match up. */
  it('leaves an ordinary draft alone', () => {
    expect(showsLockProgress({ status: 'draft' })).toBe(true);
    expect(showsLockProgress({ status: 'draft', organizerId: null })).toBe(true);
  });

  it('still hides it on a finished match, organiser or not', () => {
    expect(showsLockProgress({ status: 'completed', organizerId: 'organiser-1' })).toBe(false);
    expect(showsLockProgress({ status: 'completed' })).toBe(false);
  });
});
