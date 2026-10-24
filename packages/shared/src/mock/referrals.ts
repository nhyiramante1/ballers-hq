import type { ReferralSummary } from '../contract';
import { REFERRAL_ALPHABET, REFERRAL_ATTEMPT_LIMIT, REFERRAL_ATTEMPT_WINDOW_MS, normalizeReferralCode, referralWindowOpen } from '../referrals';
import type { MockState } from './fixtures';
import { ApiClientError } from './index';

export type MockReferralData = {
  codes: Record<string, string>;
  accountCreatedAt: Record<string, string>;
  rows: Array<{ referrerUserId: string; referredUserId: string; createdAt: string; qualifiedAt: string | null }>;
  attempts: Record<string, { count: number; at: number }>;
};
export function mockReferralApi(state: MockState) {
  const data = state.referralData ??= { codes: {}, accountCreatedAt: {}, rows: [], attempts: {} };
  const active = (id: string) => !state.deletedUserIds.includes(id) && state.players.some(p => p.id === id && !p.suspendedAt);
  function qualify() {
    const row = data.rows.find(r => r.referredUserId === state.currentUserId);
    if (row && !row.qualifiedAt && state.squads.some(s => s.memberIds.includes(state.currentUserId))) row.qualifiedAt = state.now.toISOString();
  }
  async function referral(): Promise<ReferralSummary> {
    const userId = state.currentUserId;
    if (!active(userId)) throw new ApiClientError('unauthorized', 'Sign in to continue.');
    let code = data.codes[userId];
    for (let attempt = 0; attempt < 10 && !code; attempt++) {
      const candidate = Array.from({ length: 6 }, () => REFERRAL_ALPHABET[Math.floor(Math.random() * REFERRAL_ALPHABET.length)]).join('');
      if (!Object.values(data.codes).includes(candidate)) { data.codes[userId] = candidate; code = candidate; }
    }
    if (!code) throw new ApiClientError('validation_failed', 'Could not create your invite code. Please try again.');
    const attributed = data.rows.some(r => r.referredUserId === userId);
    return { available: true, code, attributed,
      canApply: !attributed && referralWindowOpen(data.accountCreatedAt[userId] ?? '2000-01-01', state.now),
      qualifiedCount: data.rows.filter(r => r.referrerUserId === userId && r.qualifiedAt && active(r.referredUserId)).length };
  }
  return {
    qualify,
    referral,
    async applyReferral(input: { code: string }): Promise<ReferralSummary> {
      const summary = await referral();
      if (summary.attributed) throw new ApiClientError('validation_failed', 'Your inviter is already saved and cannot be changed.');
      if (!summary.canApply) throw new ApiClientError('forbidden', 'Invite codes can only be added in your first 7 days.');
      const id = state.currentUserId;
      const previous = data.attempts[id];
      const window = previous && state.now.getTime() - previous.at < REFERRAL_ATTEMPT_WINDOW_MS ? previous : { count: 0, at: state.now.getTime() };
      data.attempts[id] = window;
      if (window.count >= REFERRAL_ATTEMPT_LIMIT) throw new ApiClientError('rate_limited', 'Too many invite-code attempts. Try again in 20 minutes.');
      window.count++;
      const code = normalizeReferralCode(input.code);
      const referrer = code ? Object.keys(data.codes).find(key => data.codes[key] === code && active(key)) : undefined;
      if (referrer === id) throw new ApiClientError('validation_failed', 'You cannot use your own invite code.');
      if (!referrer) throw new ApiClientError('validation_failed', 'That invite code is not available.');
      data.rows.push({ referrerUserId: referrer, referredUserId: id, createdAt: state.now.toISOString(), qualifiedAt: null });
      qualify();
      return referral();
    },
  };
}
