import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { accounts, events, matchPlayers, matches, profiles, pushTokens, ratingHistory, referrals, squadMembers, squads, users, userBlocks, venues } from '@campus-ball/db';
import { eq } from 'drizzle-orm';
import { computePlayerRating, settledArrivalRating } from '@campus-ball/shared/rating';
import { createPlayerService } from '../player/service';
import { createReferralService } from '../referrals/service';
import { joinSquadWithNotice, createSquad } from '../squad/membership';
import { inviteToSquad, respondToInvitation } from '../squad/invitations';
import { squadInvitations } from '@campus-ball/db';
import { notifyRecruitQualified } from './recruiting-events';
import { notifyRatingsRevealed } from './rating-events';
import type { ApnsSender, PushNotification } from './apns';

describe('recruiting Home state and notification lifecycles', () => {
  let h: TestDatabase;
  beforeEach(async () => { h ??= await createTestDatabase(); await h.reset(); });
  afterAll(async () => h?.close());
  async function user(name = 'Ama') {
    const id = crypto.randomUUID();
    await h.db.insert(users).values({ id, name, email: `${id}@example.test` });
    await h.db.insert(accounts).values({ id: crypto.randomUUID(), userId: id, accountId: id, providerId: 'google' });
    await h.db.insert(profiles).values({ userId: id, displayName: name });
    await h.db.insert(pushTokens).values({ token: `token-${id}`, userId: id, platform: 'ios' });
    return id;
  }
  async function world(late = true) {
    const id = await user('Recruiter');
    const [squad] = await h.db.insert(squads).values({ name: 'Crew', normalizedHandle: crypto.randomUUID(), createdBy: id }).returning();
    await h.db.insert(squadMembers).values({ squadId: squad!.id, userId: id });
    const [venue] = await h.db.insert(venues).values({ name: 'Field', area: 'Campus', lat: 1, lng: 1 }).returning();
    const kickoff = new Date(Date.now() - 48 * 3_600_000);
    const [match] = await h.db.insert(matches).values({ squadId: squad!.id, venueId: venue!.id, hostId: id, slug: crypto.randomUUID(),
      kickoffAt: kickoff, durationMin: 90, minPlayers: 2, status: 'settled', ratingsRevealAt: kickoff, ratingsRevealedAt: new Date() }).returning();
    const audit = settledArrivalRating({ rawEngineScore: 86, raterCount: 3, kickoffAt: kickoff,
      checkedInAt: new Date(kickoff.getTime() + (late ? 45 : 0) * 60_000), attendance: late ? 'late' : 'present', firstCommittedAt: new Date(kickoff.getTime() - 60_000) });
    await h.db.insert(matchPlayers).values({ matchId: match!.id, userId: id, isVerified: true, rsvp: 'in', attendance: 'present', checkedInAt: kickoff });
    await h.db.insert(ratingHistory).values({ matchId: match!.id, userId: id, matchScore: audit.adjustedEngineScore, raterCount: 3, before: 80, after: 80 });
    await h.db.update(profiles).set({ rating: computePlayerRating([{ score: audit.adjustedEngineScore, raterCount: 3 }]) }).where(eq(profiles.userId, id));
    const [event] = await h.db.insert(events).values({ matchId: match!.id, kind: 'rating.lateness.applied',
      createdAt: new Date(Date.now() - 60_000), payload: { revision: 1, players: { [id]: audit } } }).returning();
    return { id, squad: squad!, match: match!, audit, event: event! };
  }
  const recorder = () => {
    const calls: { tokens: readonly string[]; notification: PushNotification }[] = [];
    const sender: ApnsSender = async (tokens, notification) => {
      calls.push({ tokens, notification });
      return tokens.map(token => ({ token, outcome: 'delivered' as const, status: 200 }));
    };
    return { sender, calls };
  };
  it('appears, clears across service instances, and reappears only for a new/increased deduction', async () => {
    const f = await world(), service = createPlayerService(h.db);
    expect((await service.getMine(f.id)).recruiting).toMatchObject({ unseenLateness: true, latestDeductionId: f.event.id });
    await service.update(f.id, { recruitingSeen: f.event.id });
    await service.update(f.id, { recruitingSeen: f.event.id });
    expect((await createPlayerService(h.db).getMine(f.id)).recruiting?.unseenLateness).toBe(false);
    expect((await h.db.select().from(events).where(eq(events.kind, 'profile.recruiting.seen')))).toHaveLength(1);
    await h.db.insert(events).values({ matchId: f.match.id, kind: 'rating.lateness.corrected', payload: {
      revision: 2, players: { [f.id]: { ...f.audit, penalty: 3 } }, previous: { [f.id]: f.audit },
    } });
    expect((await service.getMine(f.id)).recruiting?.unseenLateness).toBe(false);
    const [increased] = await h.db.insert(events).values({ matchId: f.match.id, kind: 'rating.lateness.corrected', payload: {
      revision: 3, players: { [f.id]: { ...f.audit, penalty: 4 } }, previous: { [f.id]: { ...f.audit, penalty: 3 } },
    } }).returning();
    expect((await service.getMine(f.id)).recruiting).toMatchObject({ unseenLateness: true, latestDeductionId: increased!.id });
    // An old device response cannot clear the new audit, or regress a newer seen marker.
    await service.update(f.id, { recruitingSeen: f.event.id });
    expect((await service.getMine(f.id)).recruiting?.unseenLateness).toBe(true);
    await service.update(f.id, { recruitingSeen: increased!.id });
    await service.update(f.id, { recruitingSeen: f.event.id });
    expect((await service.getMine(f.id)).recruiting?.unseenLateness).toBe(false);
    const stranger = await user();
    await expect(service.update(stranger, { recruitingSeen: f.event.id })).rejects.toMatchObject({ code: 'validation_failed' });
  });
  it.each([true, false])('folds a recoverable deduction into one opted-in reveal push (enabled %s)', async enabled => {
    const f = await world(); const { sender, calls } = recorder();
    await h.db.update(profiles).set({ resultsNotificationsEnabled: enabled }).where(eq(profiles.userId, f.id));
    await notifyRatingsRevealed(h.db, sender, f.match.id);
    await notifyRatingsRevealed(h.db, sender, f.match.id);
    const own = calls.filter(call => call.tokens.includes(`token-${f.id}`));
    expect(own).toHaveLength(enabled ? 1 : 0);
    if (enabled) expect(own[0]!.notification).toMatchObject({ title: 'Lateness took 5 day-rating points', url: '/recruiting' });
  });
  it('keeps ordinary reveal copy when nothing can be won back', async () => {
    const f = await world(false), { sender, calls } = recorder();
    await notifyRatingsRevealed(h.db, sender, f.match.id);
    expect(calls.some(call => call.notification.url === '/recruiting')).toBe(false);
  });
  it.each(['join', 'create', 'apply', 'invitation'] as const)('returns points and sends once for qualification by %s', async path => {
    const f = await world(), recruit = await user(), { sender, calls } = recorder();
    if (path === 'apply') {
      await h.db.insert(squadMembers).values({ squadId: f.squad.id, userId: recruit });
      const referral = createReferralService(h.db);
      const code = (await referral.summary(f.id)).code!;
      await referral.apply(recruit, code);
    } else {
      await h.db.insert(referrals).values({ referrerUserId: f.id, referredUserId: recruit });
      if (path === 'create') await createSquad(h.db, { userId: recruit, input: { name: 'New Crew' } });
      else if (path === 'invitation') {
        await inviteToSquad(h.db, { squadId: f.squad.id, inviterId: f.id, inviteeId: recruit });
        const [invitation] = await h.db.select().from(squadInvitations).where(eq(squadInvitations.inviteeId, recruit));
        await respondToInvitation(h.db, { invitationId: invitation!.id, userId: recruit, accept: true });
      }
      else await joinSquadWithNotice(h.db, { squadId: f.squad.id, userId: recruit });
    }
    await Promise.all([notifyRecruitQualified(h.db, sender, recruit), notifyRecruitQualified(h.db, sender, recruit)]);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.notification).toMatchObject({ title: 'Ama joined with your code', body: '2 day-rating points returned.', url: '/recruiting' });
    await h.db.delete(squadMembers).where(eq(squadMembers.userId, recruit));
    await notifyRecruitQualified(h.db, sender, recruit);
    expect(calls).toHaveLength(1);
  });
  it.each(['no-loss', 'opt-out'] as const)('sends no qualification push for %s', async reason => {
    const f = await world(reason !== 'no-loss'), recruit = await user(), { sender, calls } = recorder();
    if (reason === 'opt-out') await h.db.update(profiles).set({ resultsNotificationsEnabled: false }).where(eq(profiles.userId, f.id));
    await h.db.insert(referrals).values({ referrerUserId: f.id, referredUserId: recruit });
    await joinSquadWithNotice(h.db, { squadId: f.squad.id, userId: recruit });
    await notifyRecruitQualified(h.db, sender, recruit);
    expect(calls).toHaveLength(0);
  });
  it('announces only the actual remaining day points at the cap, never banked points', async () => {
    const f = await world(), { sender, calls } = recorder();
    for (let i = 0; i < 4; i++) {
      const recruit = await user();
      await h.db.insert(referrals).values({ referrerUserId: f.id, referredUserId: recruit });
      await joinSquadWithNotice(h.db, { squadId: f.squad.id, userId: recruit });
      await notifyRecruitQualified(h.db, sender, recruit);
    }
    expect(calls.map(call => call.notification.body)).toEqual([
      '2 day-rating points returned.', '2 day-rating points returned.', '1 day-rating points returned.',
    ]);
  });
  it.each(['inviter', 'recruit'] as const)('does not name a blocked recruit when the %s blocks the other player', async direction => {
    const f = await world(), recruit = await user(), { sender, calls } = recorder();
    await h.db.insert(referrals).values({ referrerUserId: f.id, referredUserId: recruit });
    await joinSquadWithNotice(h.db, { squadId: f.squad.id, userId: recruit });
    await h.db.insert(userBlocks).values({ blockerId: direction === 'inviter' ? f.id : recruit,
      blockedUserId: direction === 'inviter' ? recruit : f.id });
    await notifyRecruitQualified(h.db, sender, recruit);
    expect(calls).toHaveLength(0);
    // A block changes delivery privacy, not the already-earned restoration calculation.
    expect((await createPlayerService(h.db).getMine(f.id)).recruiting?.restored).toBe(2);
  });
  it('does not name a deleted mature recruit from a stored qualification snapshot', async () => {
    const f = await world(), recruit = await user(), { sender, calls } = recorder();
    await h.db.insert(referrals).values({ referrerUserId: f.id, referredUserId: recruit });
    await joinSquadWithNotice(h.db, { squadId: f.squad.id, userId: recruit });
    await h.db.update(referrals).set({ qualifiedAt: new Date(Date.now() - 8 * 86_400_000) })
      .where(eq(referrals.referredUserId, recruit));
    await h.db.delete(accounts).where(eq(accounts.userId, recruit));
    await h.db.delete(squadMembers).where(eq(squadMembers.userId, recruit));
    await h.db.update(profiles).set({ displayName: 'Former player' }).where(eq(profiles.userId, recruit));
    await notifyRecruitQualified(h.db, sender, recruit);
    expect(calls).toHaveLength(0);
    expect((await createPlayerService(h.db).getMine(f.id)).recruiting?.restored).toBe(2);
  });

  it('does not deliver an old qualification notice after an early departure', async () => {
    const f = await world(), recruit = await user(), { sender, calls } = recorder();
    await h.db.insert(referrals).values({ referrerUserId: f.id, referredUserId: recruit });
    await joinSquadWithNotice(h.db, { squadId: f.squad.id, userId: recruit });
    await h.db.delete(squadMembers).where(eq(squadMembers.userId, recruit));
    await notifyRecruitQualified(h.db, sender, recruit);
    expect(calls).toHaveLength(0);
  });
});
