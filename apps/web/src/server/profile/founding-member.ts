import { env } from '@/lib/env';

/** Eligibility is server-configured; a badge is earned only after its separate reveal. */
export function foundingMemberEligible(createdAt: Date | null): boolean {
  const cutoff = env.foundingMemberCutoff;
  return cutoff !== null && createdAt !== null && createdAt.getTime() < cutoff.getTime();
}
