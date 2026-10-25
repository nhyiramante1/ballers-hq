import { createHash } from 'node:crypto';
import { events, profiles, referrals } from '@campus-ball/db';
import { eq, sql } from 'drizzle-orm';
import type { DbLike } from '../match/repository';
import { loadRecruiting } from '../profile/recruiting';

export function recruitingEventId(kind: string, key: string): string {
  const hex = createHash('sha256').update(`recruiting:${kind}:${key}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
type Qualification = { recruitId: string; referrerId: string; before: number };

/** Snapshot before the qualifying write, under the inviter's profile lock. Qualification
 * remains the existing SQL trigger's job; this records only the actual returned delta.
 */
export async function prepareRecruitQualification(tx: DbLike, recruitId: string,
  applyingCode?: string): Promise<Qualification | null> {
  const [ready] = await tx.select({ ready: sql<boolean>`to_regclass('public.referrals') is not null` })
    .from(profiles).where(eq(profiles.userId, recruitId)).limit(1);
  if (!ready?.ready) return null;
  const [row] = await tx.select().from(referrals).where(eq(referrals.referredUserId, recruitId));
  if (row?.qualifiedAt) return null;
  const referrerId = row?.referrerUserId ?? (applyingCode ? (await tx.select({ id: profiles.userId })
    .from(profiles).where(sql`to_jsonb(${profiles})->>'referral_code' = ${applyingCode}`))[0]?.id : null);
  if (!referrerId || referrerId === recruitId) return null;
  await tx.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, referrerId)).for('update');
  return { recruitId, referrerId, before: (await loadRecruiting(tx, [referrerId])).get(referrerId)?.restored ?? 0 };
}

export async function recordRecruitQualification(tx: DbLike, pending: Qualification | null): Promise<void> {
  if (!pending) return;
  const [row] = await tx.select().from(referrals).where(eq(referrals.referredUserId, pending.recruitId));
  if (!row?.qualifiedAt || row.referrerUserId !== pending.referrerId) return;
  const after = (await loadRecruiting(tx, [pending.referrerId])).get(pending.referrerId)?.restored ?? 0;
  const [recruit] = await tx.select({ name: profiles.displayName }).from(profiles).where(eq(profiles.userId, pending.recruitId));
  await tx.insert(events).values({ id: recruitingEventId('qualified', pending.recruitId),
    kind: 'referral.reward.qualified', userId: pending.referrerId,
    payload: { recruitId: pending.recruitId, recruitName: recruit?.name ?? 'A player',
      returned: Math.max(0, after - pending.before) },
  }).onConflictDoNothing();
}
