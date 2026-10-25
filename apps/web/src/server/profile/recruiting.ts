import { profiles } from '@campus-ball/db';
import { eq, inArray, sql } from 'drizzle-orm';
import { displayedPlayerBadge, earnedPlayerBadges, recruitingCredit, RECRUITER_BADGE_THRESHOLD, RECRUIT_CLAWBACK_MS,
  type RecruitRatingMatch, type EarnedPlayerBadge, type RecruitingCredit } from '@campus-ball/shared/rating/recruiting';
import type { DbLike } from '../match/repository';
import { foundingMemberEligible } from './founding-member';
import { MIN_RATERS_TO_APPLY, RATING_WINDOW_MATCHES } from '@campus-ball/shared';

// Drizzle strips table qualification from Column chunks in a single-table SELECT.
// Correlated subqueries must retain the outer name, or they bind to their own user_id.
const ownerId = sql.raw('"profiles"."user_id"');

export type RecruitingView = RecruitingCredit & {
  latestDeductionId: string | null;
  unseenLateness: boolean;
  code: string | null;
  qualifiedCount: number;
  earnedBadges: EarnedPlayerBadge[];
  displayedBadge: EarnedPlayerBadge | null;
};

/** Two batched queries, independent of roster size. No writes and no per-player requests.
 * Keep pre-0044 safe: PostgreSQL resolves table names before evaluating CASE expressions.
 */
export async function loadRecruiting(db: DbLike, userIds: readonly string[], now = new Date()): Promise<Map<string, RecruitingView>> {
  const ids = [...new Set(userIds)];
  if (!ids.length) return new Map();
  const [ready] = await db.select({ ready: sql<boolean>`to_regclass('public.referrals') is not null` })
    .from(profiles).where(inArray(profiles.userId, ids)).limit(1);
  if (!ready?.ready) return new Map();
  const rows = await db.select({
    userId: profiles.userId, base: profiles.rating, createdAt: profiles.createdAt,
    ogAt: profiles.ogBadgeRevealedAt,
    code: sql<string | null>`to_jsonb(${profiles})->>'referral_code'`,
    qualified: sql<{ count: number; earnedAt: string | null }>`(select jsonb_build_object('count', count(*)::integer,
      'earnedAt', (array_agg(q.qualified_at order by q.qualified_at, q.referred_user_id))[${RECRUITER_BADGE_THRESHOLD}])
      from referrals q join profiles recruit on recruit.user_id = q.referred_user_id
      where q.referrer_user_id = ${ownerId} and q.qualified_at is not null
        and recruit.suspended_at is null
        and not exists(select 1 from events x where x.user_id = recruit.user_id and x.kind = 'referral.reward.early_exit')
        and (q.qualified_at <= ${new Date(now.getTime() - RECRUIT_CLAWBACK_MS).toISOString()}::timestamptz
          or (exists(select 1 from squad_members sm where sm.user_id = recruit.user_id)
            and exists(select 1 from accounts a where a.user_id = recruit.user_id))))`,
    choice: sql<EarnedPlayerBadge | null>`(select e.payload->>'badge' from events e
      where e.user_id = ${ownerId} and e.kind = 'profile.badge.selected'
      order by e.created_at desc, e.id desc limit 1)`,
    deduction: sql<{ id: string; seen: boolean } | null>`(select jsonb_build_object('id', e.id, 'seen',
      exists(select 1 from events s where s.user_id = ${ownerId} and s.kind = 'profile.recruiting.seen'
        and s.payload->>'deductionId' = e.id::text))
      from events e where e.kind in ('rating.lateness.applied', 'rating.lateness.corrected')
        and e.payload->'players' ? (${ownerId}::text)
        and coalesce((e.payload->'players'->(${ownerId}::text)->>'penalty')::double precision, 0)
          > coalesce((e.payload->'previous'->(${ownerId}::text)->>'penalty')::double precision, 0)
        and e.match_id in (select h.match_id from rating_history h join matches m on m.id = h.match_id
          where h.user_id = ${ownerId} and m.cancelled_at is null and h.rater_count >= ${MIN_RATERS_TO_APPLY}
          order by coalesce(m.ended_at, m.kickoff_at + m.duration_min * interval '1 minute') desc, h.match_id desc
          limit ${RATING_WINDOW_MATCHES})
      order by e.created_at desc, (e.payload->>'revision')::integer desc, e.id desc limit 1)`,
    history: sql<RecruitRatingMatch[]>`coalesce((select jsonb_agg(w.item order by w.ends_at, w.match_id) from (
      select h.match_id, coalesce(m.ended_at, m.kickoff_at + m.duration_min * interval '1 minute') as ends_at,
        jsonb_build_object('matchId', h.match_id, 'score', h.match_score, 'raterCount', h.rater_count,
          'rawEngineScore', coalesce((select (e.payload->'players'->(${ownerId}::text)->>'rawEngineScore')::double precision
            from events e where e.match_id = h.match_id
              and e.kind in ('rating.lateness.applied', 'rating.lateness.corrected')
              and e.payload->'players' ? (${ownerId}::text)
            order by (e.payload->>'revision')::integer desc, e.created_at desc, e.id desc limit 1), h.match_score)) as item
      from rating_history h join matches m on m.id = h.match_id
      where h.user_id = ${ownerId} and m.cancelled_at is null and h.rater_count >= ${MIN_RATERS_TO_APPLY}
      order by ends_at desc, h.match_id desc limit ${RATING_WINDOW_MATCHES}
    ) w), '[]'::jsonb)`,
  }).from(profiles).where(inArray(profiles.userId, ids));
  return new Map(rows.map(row => {
    const qualifiedCount = row.qualified.count;
    const evidence = { qualifiedCount, isFoundingMember: foundingMemberEligible(row.createdAt),
      ogBadgeRevealedAt: row.ogAt?.toISOString() ?? null,
      recruiterEarnedAt: row.qualified.earnedAt };
    const credit = recruitingCredit(row.history, qualifiedCount, row.base);
    // profiles.rating remains the authoritative base. Reward reads must never silently repair
    // imported/legacy bases or count a history repair as a recruiting credit.
    return [row.userId, { ...credit, code: row.code, qualifiedCount,
      latestDeductionId: row.deduction?.id ?? null, unseenLateness: row.deduction != null && !row.deduction.seen,
      earnedBadges: earnedPlayerBadges(evidence), displayedBadge: displayedPlayerBadge(evidence, row.choice) }];
  }));
}

/** Record an early exit in the SAME transaction as membership/account removal, so it cannot
 * silently regain credit when seven days later passes. Tombstone profiles/events survive deletion.
 * Profile locking serializes simultaneous departures from different squads before the fresh check.
 */
export async function recordRecruitRewardExit(tx: DbLike, userId: string, now: Date): Promise<void> {
  const [ready] = await tx.select({ ready: sql<boolean>`to_regclass('public.referrals') is not null` })
    .from(profiles).where(eq(profiles.userId, userId)).limit(1);
  if (!ready?.ready) return;
  await tx.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, userId)).for('update');
  await tx.execute(sql`insert into events(kind, user_id, created_at, payload)
    select 'referral.reward.early_exit', q.referred_user_id, ${now.toISOString()}::timestamptz,
      jsonb_build_object('qualifiedAt', q.qualified_at)
    from referrals q where q.referred_user_id = ${userId}::uuid and q.qualified_at is not null
      and q.qualified_at > ${new Date(now.getTime() - RECRUIT_CLAWBACK_MS).toISOString()}::timestamptz
      and q.qualified_at <= ${now.toISOString()}::timestamptz
      and (not exists(select 1 from accounts a where a.user_id = q.referred_user_id)
        or not exists(select 1 from squad_members sm where sm.user_id = q.referred_user_id))
      and not exists(select 1 from events e where e.user_id = q.referred_user_id and e.kind = 'referral.reward.early_exit')`);
}
