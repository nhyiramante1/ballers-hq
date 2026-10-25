import { accounts, events, profiles, referrals, type Db } from '@campus-ball/db';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { recruitingEventId } from '../referrals/reward-notice';
import type { ApnsSender } from './apns';
import { sendAppNotification, type PushDeliveryResult } from './transactional';
import { usersBlockEachOther } from '../moderation/service';
import { recruitRewardEligible } from '@campus-ball/shared/rating/recruiting';

/** Best-effort after commit, at-most-once across retries/concurrent qualification routes. */
export async function notifyRecruitQualified(db: Db, sender: ApnsSender | null,
  recruitId: string): Promise<PushDeliveryResult> {
  const empty = { sent: 0, failed: 0, retired: 0 };
  try {
    const [notice] = await db.select({ userId: events.userId, payload: events.payload }).from(events)
      .where(eq(events.id, recruitingEventId('qualified', recruitId)));
    if (!notice?.userId) return empty;
    const payload = notice.payload as { recruitName?: string; returned?: number };
    const claimed = await db.insert(events).values({ id: recruitingEventId('delivery', recruitId),
      kind: 'notification.recruiting.returned', userId: notice.userId, payload: { recruitId, status: 'claimed' },
    }).onConflictDoNothing().returning({ id: events.id });
    if (!claimed.length || !(typeof payload.returned === 'number' && payload.returned > 0)) return empty;
    const [recruit] = await db.select({ qualifiedAt: referrals.qualifiedAt, suspendedAt: profiles.suspendedAt,
      hasAccount: sql<boolean>`exists(select 1 from accounts a where a.user_id = ${recruitId}::uuid)`,
      hasSquad: sql<boolean>`exists(select 1 from squad_members sm where sm.user_id = ${recruitId}::uuid)`,
      earlyExit: sql<boolean>`exists(select 1 from events e where e.user_id = ${recruitId}::uuid and e.kind = 'referral.reward.early_exit')`,
    }).from(referrals).innerJoin(profiles, eq(profiles.userId, referrals.referredUserId))
      .where(eq(referrals.referredUserId, recruitId));
    // Mature credit survives account deletion, but a stored notice must not disclose
    // the deleted identity or bypass a block established since qualification.
    if (!recruit?.hasAccount || !recruitRewardEligible({ ...recruit, qualifiedAt: recruit.qualifiedAt?.toISOString() ?? null,
      suspended: recruit.suspendedAt !== null, now: new Date() })) return empty;
    const [active] = await db.select({ id: profiles.userId }).from(profiles).where(and(
      eq(profiles.userId, notice.userId), isNull(profiles.suspendedAt),
      sql`exists(select 1 from ${accounts} a where a.user_id = ${notice.userId}::uuid)`,
    ));
    if (!active || await usersBlockEachOther(db, notice.userId, recruitId)) return empty;
    const returned = Math.round(payload.returned * 100) / 100;
    const delivery = await sendAppNotification(db, sender, [notice.userId], {
      title: `${payload.recruitName ?? 'A player'} joined with your code`,
      body: `${returned} day-rating points returned.`, url: '/recruiting',
    }, { category: 'results' });
    await db.update(events).set({ payload: { recruitId, returned: payload.returned, status: 'complete', ...delivery } })
      .where(eq(events.id, recruitingEventId('delivery', recruitId)));
    return delivery;
  } catch {
    // Qualification is durable; a transport/configuration problem cannot undo it.
    return { sent: 0, failed: 1, retired: 0 };
  }
}
