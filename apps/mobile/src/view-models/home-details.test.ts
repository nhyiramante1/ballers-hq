import { matchSummarySchema, type MatchDetail, type MatchSummary } from '@campus-ball/shared/contract';
import { createFixtureState, createMockApi, createReviewFixtureState, type MockState } from '@campus-ball/shared/mock';
import { describe, expect, it } from 'vitest';

import { homeDetailIds } from './home-details';
import { hasPlayedEvidence, homeHistory } from './home-history';
import { homeMatchTimeline, homeTimelineNeedsRefresh, latestFinishedTimeline, ratingsActuallyRevealed } from './home-match-timeline';
import { latestHomeResult } from './home-result-banner';
import { latestHomeReveal, newerMatchHasKickedOff } from './home-reveal';
import { orderMatches } from './match';

/**
 * **#279 fix 1 is only safe if a summary decides Home exactly as its own detail did.**
 *
 * Home used to receive a full detail for every match and now receives summaries. Several Home
 * functions read optional fields — `players`, `ratingReceived`, `mvpResult` — that a summary does
 * not carry, and on a summary they read `undefined` **without failing**. A typecheck cannot see
 * that, so this suite compares the two directly.
 *
 * **Summaries are derived by parsing each detail through `matchSummarySchema`**, which strips what
 * a summary does not carry. The mock's own `listMatches` returns detail-shaped objects, so using it
 * as "the summaries" would make every comparison here pass whatever the code did.
 */
type Pair = { detail: MatchDetail; summary: MatchSummary };

async function pairs(state: MockState): Promise<Pair[]> {
  const api = createMockApi(state);
  const listed = await api.listMatches();
  const details = await Promise.all(listed.map((match) => api.getMatch(match.id)));
  return details.map((detail) => ({ detail, summary: matchSummarySchema.parse(detail) }));
}

/** Instants either side of everything Home's clock cares about, for one match. */
function probes(match: MatchSummary): Date[] {
  const kickoff = Date.parse(match.kickoffAt);
  const end = kickoff + match.durationMin * 60_000;
  const reveal = match.ratingsRevealedAt ? Date.parse(match.ratingsRevealedAt) : end + 24 * 3_600_000;
  return [kickoff - 3_600_000, kickoff + 60_000, end + 60_000, reveal - 60_000, reveal + 60_000,
    reveal + 47 * 3_600_000, reveal + 49 * 3_600_000].map((at) => new Date(at));
}

const ids = <T extends { id: string }>(matches: readonly T[]) => matches.map((match) => match.id);

function expectHomeAgrees(all: Pair[]) {
  const details = all.map((pair) => pair.detail);
  const summaries = all.map((pair) => pair.summary);
  const instants = summaries.flatMap(probes);

  for (const { detail, summary } of all) {
    expect(hasPlayedEvidence(summary), `played: ${detail.id}`).toBe(hasPlayedEvidence(detail));
    for (const now of instants) {
      expect(ratingsActuallyRevealed(summary, now), `revealed: ${detail.id} @ ${now.toISOString()}`)
        .toBe(ratingsActuallyRevealed(detail, now));
      expect(homeMatchTimeline(summary, now), `timeline: ${detail.id} @ ${now.toISOString()}`)
        .toEqual(homeMatchTimeline(detail, now));
    }
  }

  expect(ids(orderMatches([...summaries]))).toEqual(ids(orderMatches([...details])));
  expect(ids(homeHistory(summaries))).toEqual(ids(homeHistory(details)));
  for (const now of instants) {
    const at = now.toISOString();
    const hasNext = Boolean(orderMatches([...summaries])[0]);
    expect(latestFinishedTimeline(summaries.filter(hasPlayedEvidence), now)?.id, `timeline pick @ ${at}`)
      .toBe(latestFinishedTimeline(details.filter(hasPlayedEvidence), now)?.id);
    expect(latestHomeResult(summaries, hasNext, now)?.id, `result pick @ ${at}`)
      .toBe(latestHomeResult(details, hasNext, now)?.id);
    const summaryReveal = latestHomeReveal(summaries, now);
    const detailReveal = latestHomeReveal(details, now);
    expect(summaryReveal?.id, `reveal pick @ ${at}`).toBe(detailReveal?.id);
    if (summaryReveal && detailReveal) {
      expect(newerMatchHasKickedOff(summaries, summaryReveal, now), `reveal lowered @ ${at}`)
        .toBe(newerMatchHasKickedOff(details, detailReveal, now));
    }
    expect(homeTimelineNeedsRefresh(summaries, now), `needs refresh @ ${at}`)
      .toBe(homeTimelineNeedsRefresh(details, now));
    expect(homeDetailIds(summaries, now), `detail ids @ ${at}`).toEqual(homeDetailIds(details, now));
  }
}

/**
 * **The case fix 1 broke before `counts.attended` existed.** A finished, revealed match whose
 * attendance was recorded — by the host, a vouch or attendance repair — with nobody tapping
 * check-in, seen by somebody who was not marked present themselves. From `checkedIn` alone the
 * summary called it unplayed and Home dropped it from the timeline, the banner and the reveal.
 */
function attendanceRecordedWithoutCheckIn(): { state: MockState; matchId: string } {
  const state = createReviewFixtureState(new Date('2026-10-15T20:00:00Z'));
  const match = state.matches.find((candidate) => candidate.status === 'completed' || candidate.status === 'settled');
  if (!match) throw new Error('the review fixture has no finished match to stage');
  const teammate = match.players.find((player) => player.userId !== state.currentUserId);
  if (!teammate) throw new Error('the staged match has nobody but the viewer');
  for (const player of match.players) {
    player.checkedInAt = null;
    player.attendance = player === teammate ? 'present' : 'unknown';
  }
  match.viewer = { ...match.viewer, hasCheckedIn: false, attendance: 'unknown' };
  match.notPlayedAt = null;
  match.attendanceUnrecorded = false;
  state.ratingsRevealedAt = { ...state.ratingsRevealedAt, [match.id]: '2026-10-15T19:00:00Z' };
  return { state, matchId: match.id };
}

describe('Home decides the same on a summary as on its detail', () => {
  it('for the default fixtures', async () => {
    expectHomeAgrees(await pairs(createFixtureState()));
  });

  it('for the review fixtures, which carry finished and revealed matches', async () => {
    expectHomeAgrees(await pairs(createReviewFixtureState(new Date('2026-10-15T20:00:00Z'))));
  });

  it('when attendance was recorded and nobody checked in', async () => {
    const { state, matchId } = attendanceRecordedWithoutCheckIn();
    const all = await pairs(state);
    const staged = all.find((pair) => pair.detail.id === matchId);
    if (!staged) throw new Error('the staged match did not come back from the list');

    // The staging is what it claims, or this test proves nothing.
    expect(staged.detail.counts.checkedIn).toBe(0);
    expect(staged.detail.counts.attended).toBe(1);
    expect(hasPlayedEvidence(staged.detail)).toBe(true);

    expect(hasPlayedEvidence(staged.summary)).toBe(true);
    expectHomeAgrees(all);
  });
});

describe('homeDetailIds', () => {
  it('asks for the next match and the latest reveal', async () => {
    const { state, matchId } = attendanceRecordedWithoutCheckIn();
    const summaries = (await pairs(state)).map((pair) => pair.summary);
    const now = new Date('2026-10-15T20:00:00Z');
    const next = orderMatches([...summaries])[0];

    expect(latestHomeReveal(summaries, now)?.id).toBe(matchId);
    expect(homeDetailIds(summaries, now)).toEqual([next?.id, matchId].filter(Boolean));
  });

  /** The point of the fix: the cost stops growing with the length of a squad's history. */
  it('never asks for more than two, however long the history', async () => {
    const summaries = (await pairs(createReviewFixtureState(new Date('2026-10-15T20:00:00Z'))))
      .map((pair) => pair.summary);
    expect(summaries.length).toBeGreaterThan(2);
    expect(homeDetailIds(summaries, new Date('2026-10-15T20:00:00Z')).length).toBeLessThanOrEqual(2);
  });

  it('asks for nothing on an empty Home', () => {
    expect(homeDetailIds([], new Date())).toEqual([]);
  });
});
