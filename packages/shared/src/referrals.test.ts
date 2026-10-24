import { describe, expect, it } from 'vitest';
import { normalizeReferralCode, referralUrl, referralWindowOpen } from './referrals';
import { createMockApi } from './mock';
import { createFixtureState } from './mock/fixtures';
import { mockReferralApi } from './mock/referrals';

describe('invite links and demo parity', () => {
  it('normalizes valid prefill and rejects ambiguous or untrusted parameters', () => {
    expect(normalizeReferralCode(' abc234 ')).toBe('ABC234');
    for (const invalid of ['ABC01O', 'ABCDEF<script>', ['ABCDEF'], null, 'ABCDE']) expect(normalizeReferralCode(invalid)).toBeNull();
    expect(referralUrl('ABC234')).toBe('https://ball.nhyiramante.com/join?ref=ABC234');
    expect(referralWindowOpen('2026-10-17T12:00:00Z', new Date('2026-10-24T12:00:00Z'))).toBe(true);
    expect(referralWindowOpen('2026-10-17T11:59:59Z', new Date('2026-10-24T12:00:00Z'))).toBe(false);
  });
  it('saves attribution once and qualifies on creating a squad, without verified email', async () => {
    const state = createFixtureState();
    const recruit = state.currentUserId;
    const inviter = state.players.find(p => p.id !== recruit)?.id;
    if (!inviter) throw new Error('Missing inviter fixture');
    state.squads = [];
    state.referralData = { codes: { [inviter]: 'ABC234' }, accountCreatedAt: { [recruit]: state.now.toISOString() }, attempts: {}, rows: [] };
    const api = createMockApi(state);
    const summary = await api.applyReferral({ code: 'abc234' });
    expect(summary.attributed).toBe(true);
    expect(api.listReferrals()[0]?.qualifiedAt).toBeNull();
    await api.createSquad({ name: 'Recruit squad' });
    expect(api.listReferrals()[0]?.qualifiedAt).toBe(state.now.toISOString());
    await expect(api.applyReferral({ code: 'ABC234' })).rejects.toThrow('already saved');
    // The seed remains isolated, including private attribution state.
    expect(state.referralData.rows).toHaveLength(0);
  });
  it('mirrors qualified counts, deletion/suspension exclusions and persistent failed-guess limits', async () => {
    const state = createFixtureState();
    const inviter = state.currentUserId;
    const recruit = state.players.find(p => p.id !== inviter);
    if (!recruit) throw new Error('Missing recruit fixture');
    state.referralData = { codes: { [inviter]: 'ABC234' }, accountCreatedAt: {}, attempts: {},
      rows: [{ referrerUserId: inviter, referredUserId: recruit.id, createdAt: state.now.toISOString(), qualifiedAt: state.now.toISOString() }] };
    const mock = mockReferralApi(state);
    expect((await mock.referral()).qualifiedCount).toBe(1);
    recruit.suspendedAt = state.now.toISOString();
    expect((await mock.referral()).qualifiedCount).toBe(0);
    recruit.suspendedAt = null; state.deletedUserIds.push(recruit.id);
    expect((await mock.referral()).qualifiedCount).toBe(0);
    state.referralData.accountCreatedAt[inviter] = state.now.toISOString();
    await expect(mock.applyReferral({ code: 'ABC234' })).rejects.toThrow('own invite code');
    for (let n = 0; n < 4; n++) await expect(mock.applyReferral({ code: 'ZZZZZZ' })).rejects.toThrow('not available');
    await expect(mock.applyReferral({ code: 'ZZZZZZ' })).rejects.toMatchObject({ code: 'rate_limited' });
  });
});
