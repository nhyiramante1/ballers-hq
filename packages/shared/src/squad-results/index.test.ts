import { describe, expect, it } from 'vitest';
import { squadHeadToHead, squadResultRecord, type SquadResultRow } from './index';

const now = new Date('2026-09-15T00:00:00Z');
const row = (patch: Partial<SquadResultRow> = {}): SquadResultRow => ({
  homeSquadId: 'home', awaySquadId: 'away', accepted: true, cancelled: false,
  scheduledEnd: new Date('2026-09-10T00:00:00Z'), outcome: 'home_win',
  forfeitedSide: null,
  challengeClosesAt: new Date('2026-09-14T00:00:00Z'), disputedAt: null,
  disputedBySquadId: null, ...patch,
});
const opponent = { id: 'away', name: 'Away', timezone: 'America/Detroit', crest: null };

describe('squad result aggregates', () => {
  it('counts only final results with inverse home/away perspective and no invented losses', () => {
    const rows = [row(), row({ outcome: 'draw' }), row({ outcome: 'away_win' }),
      row({ challengeClosesAt: new Date('2026-09-16T00:00:00Z') }),
      row({ accepted: false }), row({ cancelled: true }), row({ awaySquadId: null }),
      row({ awaySquadId: null, opponentName: 'Off app' })];
    expect(squadResultRecord(rows, 'home', now)).toMatchObject({ wins: 1, draws: 1, losses: 1 });
    expect(squadResultRecord(rows, 'away', now)).toMatchObject({ wins: 1, draws: 1, losses: 1 });
  });

  it('attributes disputes to away and closed-unreported to home, while withdrawal removes dispute count', () => {
    const rows = [row({ disputedAt: now, disputedBySquadId: 'away' }),
      row({ disputedAt: now, disputedBySquadId: 'home' }), row({ outcome: null, challengeClosesAt: null }),
      row({ outcome: null, challengeClosesAt: null, scheduledEnd: new Date('2026-09-14T00:00:00Z') }),
      row({ disputedAt: null })];
    expect(squadResultRecord(rows, 'home', now)).toEqual({ wins: 1, draws: 0, losses: 0, disputesRaised: 1, unreportedAsHome: 1 });
    expect(squadResultRecord(rows, 'away', now)).toEqual({ wins: 0, draws: 0, losses: 1, disputesRaised: 1, unreportedAsHome: 0 });
  });

  it('projects head-to-head from the subject perspective', () => {
    expect(squadHeadToHead([row(), row({ disputedAt: now, disputedBySquadId: 'away' })], 'home', opponent, now)).toMatchObject({
      wins: 1, losses: 0, disputesRaisedBySubject: 0, disputesRaisedByOpponent: 1,
    });
  });

  it('counts a double forfeit as a loss for both squads, never a draw or unreported result', () => {
    const doubleForfeit = row({ outcome: null, forfeitedSide: 'both' });
    expect(squadResultRecord([doubleForfeit], 'home', now)).toEqual({
      wins: 0, draws: 0, losses: 1, disputesRaised: 0, unreportedAsHome: 0,
    });
    expect(squadResultRecord([doubleForfeit], 'away', now)).toEqual({
      wins: 0, draws: 0, losses: 1, disputesRaised: 0, unreportedAsHome: 0,
    });
    expect(squadHeadToHead([doubleForfeit], 'home', opponent, now)).toMatchObject({
      wins: 0, draws: 0, losses: 1,
    });
  });

  it.each(['home', 'away'] as const)(
    'pauses a disputed double forfeit and attributes the dispute to %s',
    (disputedBySquadId) => {
      const disputed = row({
        outcome: null, forfeitedSide: 'both', disputedAt: now, disputedBySquadId,
      });
      expect(squadResultRecord([disputed], disputedBySquadId, now)).toEqual({
        wins: 0, draws: 0, losses: 0, disputesRaised: 1, unreportedAsHome: 0,
      });
      expect(squadResultRecord(
        [disputed], disputedBySquadId === 'home' ? 'away' : 'home', now,
      )).toEqual({
        wins: 0, draws: 0, losses: 0, disputesRaised: 0, unreportedAsHome: 0,
      });
    },
  );
});
