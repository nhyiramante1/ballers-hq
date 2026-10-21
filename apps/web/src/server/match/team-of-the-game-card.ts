import { createHash } from 'node:crypto';
import { and, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { matches, squads, venues, type Db } from '@campus-ball/db';
import { dayRankingForMatch, type DayFormRating, type FormDirection } from '@campus-ball/shared/day-ranking';
import { gameTeamPoints, teamOfTheGame } from '@campus-ball/shared/team-of-the-game';
import type { Position } from '@campus-ball/shared';
import type { TeamColour, MatchPlayer } from '@campus-ball/shared/contract';
import { footballDisplayName } from '@campus-ball/shared/player-name';
import { latenessAuditsFromPayloads } from '../rating/lateness';
import { resultCardBlockedCandidateIds } from './result-card';

export type GameTeamPosterPlayer = { id: string; name: string; number: number | null; colour: TeamColour; position: Position; score: number | null; xPercent: number; yPercent: number; hasPreferredPosition?: boolean; formDirection?: FormDirection };
export type GameTeamCard = { version: string; matchId: string; squad: string; kickoffAt: string; timezone: string; venue: string; players: GameTeamPosterPlayer[] };

type SnapshotPlayer = Pick<MatchPlayer, 'id' | 'userId' | 'squadId' | 'team' | 'isVerified' | 'checkedInAt' | 'attendance'> & {
  guestName: string | null; guestJerseyNo: number | null; lineupPosition: Position | null; lineupOrdinal: number | null;
};
type SnapshotRoster = { player: SnapshotPlayer; profile: { displayName: string; nickname: string | null; jerseyNo: number | null;
  positions: Position[]; visibility: string; suspendedAt: string | null } | null; show: boolean; form: DayFormRating };

/** One indexed snapshot query checks every rendered input, including consent and not-played state.
 * It reads only the per-match comparison pair, not full match detail, history collections,
 * authority, podium or player cards. */
export async function loadGameTeamCard(db: Db, slug: string, now = new Date()): Promise<GameTeamCard | null> {
  const away = alias(squads, 'game_team_away');
  const [base] = await db.select({ match: matches, squad: squads.name, timezone: squads.timezone, venue: venues.name, awaySuspended: away.suspendedAt,
    roster: sql<SnapshotRoster[]>`coalesce((select jsonb_agg(jsonb_build_object(
      'player', jsonb_build_object('id', mp.id, 'userId', mp.user_id, 'squadId', mp.squad_id, 'team', mp.team,
        'isVerified', mp.is_verified, 'checkedInAt', mp.checked_in_at, 'attendance', mp.attendance,
        'guestName', mp.guest_name, 'guestJerseyNo', mp.guest_jersey_no, 'lineupPosition', mp.lineup_position, 'lineupOrdinal', mp.lineup_ordinal),
      'profile', case when p.user_id is null then null else jsonb_build_object('displayName', p.display_name, 'nickname', p.nickname,
        'jerseyNo', p.jersey_no, 'positions', p.positions, 'visibility', p.visibility, 'suspendedAt', p.suspended_at) end,
      'show', coalesce((to_jsonb(p)->>'show_day_rating')::boolean, true),
      'form', jsonb_build_object('overall', coalesce(rh.before, p.rating), 'matchScore', rh.match_score)) order by mp.id)
      from match_players mp left join profiles p on p.user_id = mp.user_id
      left join rating_history rh on rh.user_id = mp.user_id and rh.match_id = mp.match_id
      where mp.match_id = ${matches.id}), '[]'::jsonb)`,
    received: sql<{ raterId: string; rateeId: string; overall: number }[]>`coalesce((select jsonb_agg(jsonb_build_object(
      'raterId', r.rater_id, 'rateeId', r.ratee_id, 'overall', r.overall) order by r.rater_id, r.ratee_id)
      from ratings r where r.match_id = ${matches.id}), '[]'::jsonb)`,
    auditPayloads: sql<unknown[]>`coalesce((select jsonb_agg(e.payload) from events e where e.match_id = ${matches.id}
      and e.kind in ('rating.lateness.applied', 'rating.lateness.corrected')), '[]'::jsonb)`,
    blocks: sql<{ blockerId: string; blockedUserId: string }[]>`coalesce((select jsonb_agg(jsonb_build_object(
      'blockerId', b.blocker_id, 'blockedUserId', b.blocked_user_id)) from user_blocks b where
      b.blocker_id in (select user_id from match_players where match_id = ${matches.id})
      or b.blocked_user_id in (select user_id from match_players where match_id = ${matches.id})), '[]'::jsonb)`,
  })
    .from(matches).innerJoin(squads, eq(squads.id, matches.squadId)).innerJoin(venues, eq(venues.id, matches.venueId))
    .leftJoin(away, eq(away.id, matches.awaySquadId)).where(and(eq(matches.slug, slug), isNull(squads.suspendedAt),
      isNull(matches.cancelledAt), lte(matches.ratingsRevealedAt, now), inArray(matches.status, ['completed', 'settled'])));
  if (!base || !base.match.ratingsRevealedAt || base.match.ratingsRevealedAt > now || base.match.cancelledAt
    || !['completed', 'settled'].includes(base.match.status) || base.awaySuspended) return null;
  const match = base.match;
  const { roster, received, blocks } = base;
  const audits = latenessAuditsFromPayloads(base.auditPayloads);
  const ids = roster.flatMap(row => row.player.userId ? [row.player.userId] : []);
  const blocked = resultCardBlockedCandidateIds(ids, ids, blocks);
  const players = roster.map(({ player, profile }) => {
    const shares = match.awaySquadId === null || (player.squadId === match.awaySquadId ? match.awaySharesLineup : match.homeSharesLineup) !== false;
    return { id: player.id, userId: player.userId,
      displayName: player.userId ? footballDisplayName({ displayName: profile?.displayName ?? 'Player', nickname: profile?.nickname ?? null }) : player.guestName ?? 'Guest',
      jerseyNo: player.userId ? profile?.jerseyNo ?? null : player.guestJerseyNo,
      team: player.team, preferredPositions: profile?.positions ?? [],
      lineupSlot: shares && player.lineupPosition && player.lineupOrdinal ? { position: player.lineupPosition, ordinal: player.lineupOrdinal } : null,
      isVerified: player.isVerified, checkedInAt: player.checkedInAt, attendance: player.attendance,
    };
  });
  const reveal = { status: match.status, ratingsRevealedAt: match.ratingsRevealedAt!.toISOString(), players };
  const ranking = dayRankingForMatch(reveal, received, null, new Map(roster.flatMap(row => row.player.userId ? [[row.player.userId, row.show] as const] : [])),
    new Map([...audits].map(([id, audit]) => [id, audit.adjustedDayScore])), now,
    new Map(roster.flatMap(row => row.player.userId ? [[row.player.userId, { overall: row.form.overall,
      matchScore: audits.get(row.player.userId)?.adjustedEngineScore ?? row.form.matchScore }] as const] : [])));
  const team = teamOfTheGame({ ...reveal, dayRanking: ranking }, now.getTime());
  if (!team) return null;
  const visible = new Set(roster.filter(row => row.player.userId === null ? row.player.guestName !== null
    : row.profile?.visibility === 'public' && row.profile.suspendedAt === null && !blocked.has(row.player.userId)).map(row => row.player.id));
  const selected = gameTeamPoints(team).filter(entry => visible.has(entry.player.id));
  if (!selected.length) return null;
  const card: Omit<GameTeamCard, 'version'> = { matchId: match.id, squad: base.squad, kickoffAt: match.kickoffAt.toISOString(),
    timezone: base.timezone, venue: base.venue,
    players: selected.map(({ player, position, score, formDirection, xPercent, yPercent }) => ({ id: player.id, name: player.displayName,
      number: player.jerseyNo, colour: player.team === 'b' ? match.teamBColour : match.teamAColour, position, score, xPercent, yPercent,
      hasPreferredPosition: player.preferredPositions.length > 0, formDirection: score === null ? null : formDirection ?? null })) };
  return { ...card, version: `tg4-${createHash('sha256').update(JSON.stringify(card)).digest('hex')}` };
}
