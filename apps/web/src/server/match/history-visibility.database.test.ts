import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { events, matches, matchPlayers, profiles } from '@campus-ball/db';
import { and, eq, sql } from 'drizzle-orm';
import { HIDDEN_HISTORY_EVENT, NOT_PLAYED_UNDO_MS } from '@campus-ball/shared/history-visibility';
import { removeMatchFromHistory } from './history-visibility';
import { setMatchNotPlayed } from './not-played';
import { createMatchService } from './service';
import { loadHistories } from '../player/service';
import { historyRemovalWorld } from './testing/history-removal-world';
const now = new Date('2026-10-19T12:00Z');
describe('cancelled history visibility against PostgreSQL', () => {
  let h: TestDatabase;
  beforeEach(async () => { h ??= await createTestDatabase(); await h.reset(); vi.useFakeTimers({ toFake:['Date'] }); vi.setSystemTime(now); });
  afterEach(() => vi.useRealTimers());
  afterAll(async () => h?.close());
  const act = (matchId:string, userId:string, at=now) => removeMatchFromHistory(h.db,{ matchId,userId,now:at });
  it.each(['host','owner','manager'] as const)('allows a %s and retains all rows plus one actor audit', async seat => {
    const w = await historyRemovalWorld(h.db,now), service = createMatchService(h.db);
    const before = await h.db.select().from(profiles);
    for (const user of [w.host,w.owner,w.manager,w.member]) expect((await service.list(user.id)).some(row=>row.id===w.match.id)).toBe(true);
    expect((await service.get(w.match.id,w[seat].id)).viewer.canRemoveFromHistory).toBe(true);
    await act(w.match.id,w[seat].id); await act(w.match.id,w[seat].id);
    for (const user of [w.host,w.owner,w.manager,w.member]) expect((await service.list(user.id)).some(row=>row.id===w.match.id)).toBe(false);
    const retained = await service.get(w.match.id,w.member.id);
    expect(retained.hiddenFromHistoryAt).toBe(now.toISOString());
    expect(retained.viewer.canRemoveFromHistory).toBe(false);
    expect(retained.viewer.historyRemovalAvailableAt).toBeNull();
    expect(await h.db.select().from(matches).where(eq(matches.id,w.match.id))).toHaveLength(1);
    expect(await h.db.select().from(matchPlayers).where(eq(matchPlayers.matchId,w.match.id))).toHaveLength(4);
    expect(await h.db.select().from(profiles)).toEqual(before);
    expect(await loadHistories(h.db,[w.member.id],now)).toEqual(new Map());
    const audit = await h.db.select().from(events).where(and(eq(events.matchId,w.match.id),eq(events.kind,HIDDEN_HISTORY_EVENT)));
    expect(audit).toHaveLength(1); expect(audit[0]).toMatchObject({userId:w[seat].id,createdAt:now});
  });
  it('allows the neutral organiser while excluding squad controllers on an organised fixture', async () => {
    const w = await historyRemovalWorld(h.db,now);
    await h.db.update(matches).set({organizerUserId:w.organiser.id}).where(eq(matches.id,w.match.id));
    await expect(act(w.match.id,w.owner.id)).rejects.toMatchObject({code:'forbidden'});
    await expect(act(w.match.id,w.organiser.id)).resolves.toBeUndefined();
  });
  it('refuses ordinary members, outsiders and non-cancelled matches', async () => {
    const w = await historyRemovalWorld(h.db,now);
    expect((await createMatchService(h.db).get(w.match.id,w.member.id)).viewer.historyRemovalAvailableAt).toBeNull();
    await expect(act(w.match.id,w.member.id)).rejects.toMatchObject({code:'forbidden'});
    await expect(act(w.match.id,crypto.randomUUID())).rejects.toMatchObject({code:'forbidden'});
    await h.db.update(matches).set({cancelledAt:null,status:'completed'}).where(eq(matches.id,w.match.id));
    await expect(act(w.match.id,w.host.id)).rejects.toMatchObject({code:'validation_failed'});
  });
  it('keeps undo available until the exact 72-hour boundary, then permits removal', async () => {
    const w = await historyRemovalWorld(h.db,now,false), markedAt = new Date(now.getTime()-NOT_PLAYED_UNDO_MS+1);
    await setMatchNotPlayed(h.db,{matchId:w.match.id,actorId:w.host.id,now:markedAt});
    const service = createMatchService(h.db), pending = await service.get(w.match.id,w.manager.id);
    expect(pending.viewer).toMatchObject({canUndoNotPlayed:true,canRemoveFromHistory:false,historyRemovalAvailableAt:new Date(now.getTime()+1).toISOString()});
    await expect(act(w.match.id,w.manager.id)).rejects.toMatchObject({code:'rsvp_closed'});
    const deadline = new Date(now.getTime()+1); vi.setSystemTime(deadline);
    expect((await service.get(w.match.id,w.manager.id)).viewer).toMatchObject({canUndoNotPlayed:false,canRemoveFromHistory:true});
    await act(w.match.id,w.manager.id,deadline);
    // Even an old internal retry cannot restore a hidden match with an earlier timestamp.
    await expect(setMatchNotPlayed(h.db,{matchId:w.match.id,actorId:w.host.id,undo:true,now:markedAt})).rejects.toMatchObject({code:'rsvp_closed'});
    expect((await service.list(w.member.id)).some(row=>row.id===w.match.id)).toBe(false);
  });
  it('preserves visibility when not-played is undone inside the window', async () => {
    const w = await historyRemovalWorld(h.db,now,false);
    await setMatchNotPlayed(h.db,{matchId:w.match.id,actorId:w.host.id,now:new Date(now.getTime()-60_000)});
    await setMatchNotPlayed(h.db,{matchId:w.match.id,actorId:w.manager.id,undo:true,now});
    await expect(act(w.match.id,w.host.id)).rejects.toMatchObject({code:'validation_failed'});
    expect((await createMatchService(h.db).list(w.member.id)).some(row=>row.id===w.match.id)).toBe(true);
  });
  it('rolls the audit event back if the final match update fails', async () => {
    const w = await historyRemovalWorld(h.db,now);
    await h.db.execute(sql`CREATE FUNCTION reject_history_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced rollback'; END $$`);
    await h.db.execute(sql`CREATE TRIGGER reject_history_update BEFORE UPDATE ON matches FOR EACH ROW EXECUTE FUNCTION reject_history_update()`);
    try {
      await expect(act(w.match.id,w.host.id)).rejects.toThrow();
      expect(await h.db.select().from(events).where(eq(events.kind,HIDDEN_HISTORY_EVENT))).toHaveLength(0);
      expect((await createMatchService(h.db).list(w.member.id)).some(row=>row.id===w.match.id)).toBe(true);
    } finally { await h.db.execute(sql`DROP TRIGGER reject_history_update ON matches`); await h.db.execute(sql`DROP FUNCTION reject_history_update()`); }
  });
});
