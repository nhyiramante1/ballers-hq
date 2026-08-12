import type { MatchDetail, MatchSummary } from '@campus-ball/shared/contract';
import type { MatchStatus } from '@campus-ball/shared';
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it } from 'vitest';

import { countdownLabel, kickoffIso, orderMatches, requiredRoleBlocker, rsvpCopy, separateRoster, statusLabel, viewerOwnsRole } from './match';

async function fixtures(): Promise<{ summaries: MatchSummary[]; detail: MatchDetail }> {
  const api = createMockApi();
  const summaries = await api.listMatches();
  const first = summaries[0];
  if (!first) throw new Error('Fixture match missing');
  return { summaries, detail: await api.getMatch(first.id) };
}

describe('match view model', () => {
  it('orders urgent states before later filling matches', async () => {
    const { summaries } = await fixtures();
    expect(orderMatches(summaries).map((match) => match.status)).toEqual(['at_risk', 'locked', 'filling', 'filling']);
  });

  it('formats countdowns without negative time', () => {
    const now = new Date('2026-08-15T14:30:00.000Z');
    expect(countdownLabel('2026-08-15T16:00:00.000Z', now)).toBe('Starts in 1h 30m');
    expect(countdownLabel('2026-08-15T14:00:00.000Z', now)).toBe('Kickoff time reached');
  });

  it('uses explicit conditional RSVP copy', () => expect(rsvpCopy('conditional')).toBe('In if it locks'));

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

  it('labels every contract status', () => {
    const statuses: MatchStatus[] = ['draft', 'filling', 'locked', 'at_risk', 'live', 'completed', 'settled', 'cancelled'];
    expect(statuses.map(statusLabel)).toEqual([
      'DRAFT', 'FILLING', 'MATCH IS ON', 'AT RISK', 'LIVE', 'COMPLETED', 'SETTLED', 'CANCELLED',
    ]);
  });

  it('converts wall-clock time in the squad timezone to UTC', () => {
    // 22 Aug is EDT (UTC-4), so 4:30 PM local is 20:30Z. The old implementation
    // returned 16:30Z by treating local time as UTC, which was only ever right
    // because the previous timezone was UTC+0.
    expect(kickoffIso('2026-08-22', '4:30 PM')).toBe('2026-08-22T20:30:00.000Z');
    expect(kickoffIso('2026-08-22', '12:05 AM')).toBe('2026-08-22T04:05:00.000Z');
  });

  it('respects daylight saving — the same wall time maps to different instants', () => {
    // January is EST (UTC-5), July is EDT (UTC-4). A fixed offset would get one wrong.
    expect(kickoffIso('2026-01-15', '4:00 PM')).toBe('2026-01-15T21:00:00.000Z');
    expect(kickoffIso('2026-07-15', '4:00 PM')).toBe('2026-07-15T20:00:00.000Z');
  });

  it('rejects impossible or malformed kickoff values', () => {
    expect(kickoffIso('2026-02-30', '4:00 PM')).toBeNull();
    expect(kickoffIso('2026-08-22', '16:00')).toBeNull();
  });

  it('uses stable player identity for role ownership', () => {
    const role = { kind: 'ball' as const, isRequired: true, claimedBy: { id: '10000000-0000-4000-8000-000000000001', displayName: 'Same Name' } };
    expect(viewerOwnsRole(role, '10000000-0000-4000-8000-000000000001')).toBe(true);
    expect(viewerOwnsRole(role, '10000000-0000-4000-8000-000000000002')).toBe(false);
    expect(viewerOwnsRole(role, null)).toBe(false);
  });
});
