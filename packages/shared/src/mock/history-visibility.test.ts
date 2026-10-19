import { describe, expect, it } from 'vitest';
import { createMockApi, createReviewFixtureState } from './index';
import { NOT_PLAYED_UNDO_MS } from '../history-visibility';
const now = new Date('2026-10-19T12:00Z');
function world(cancelled=true) {
  const seed = createReviewFixtureState(now), match = seed.matches.find(row=>row.slug==='review-squad-completed');
  if (!match) throw new Error('Missing match');
  match.hostId = seed.currentUserId; match.organizerId = null;
  if(cancelled) { match.status='cancelled'; match.notPlayedAt=null; }
  return { seed, match, api:createMockApi(seed) };
}
describe('mock cancelled history removal',()=>{
  it('removes list entries, retains direct reads and writes one actor audit on retry',async()=>{
    const {api,match,seed}=world();
    expect((await api.listMatches()).some(row=>row.id===match.id)).toBe(true);
    const hidden=await api.removeFromHistory(match.id);
    expect(hidden.hiddenFromHistoryAt).toBe(now.toISOString());
    expect(hidden.viewer.canRemoveFromHistory).toBe(false);
    expect((await api.listMatches()).some(row=>row.id===match.id)).toBe(false);
    expect((await api.getMatchBySlug(match.slug)).id).toBe(match.id);
    await api.removeFromHistory(match.id);
    expect(api.listHistoryRemovals()).toEqual([{matchId:match.id,userId:seed.currentUserId,at:now.toISOString()}]);
  });
  it('preserves the entire not-played undo window, then blocks reinstatement',async()=>{
    const {api,match}=world(false);
    await api.setMatchNotPlayed(match.id);
    api.advanceTo(new Date(now.getTime()+NOT_PLAYED_UNDO_MS-1));
    expect((await api.getMatch(match.id)).viewer).toMatchObject({canUndoNotPlayed:true,canRemoveFromHistory:false});
    await expect(api.removeFromHistory(match.id)).rejects.toMatchObject({code:'rsvp_closed'});
    api.advanceTo(new Date(now.getTime()+NOT_PLAYED_UNDO_MS));
    expect((await api.getMatch(match.id)).viewer).toMatchObject({canUndoNotPlayed:false,canRemoveFromHistory:true});
    await api.removeFromHistory(match.id);
    api.advanceTo(now);
    await expect(api.setMatchNotPlayed(match.id,true)).rejects.toMatchObject({code:'rsvp_closed'});
  });
  it('does not offer removal to a regular member',async()=>{
    const {seed,match}=world();
    const member=match.players.find(row=>row.userId&&row.userId!==match.hostId);
    const squad=seed.squads.find(row=>row.id===match.squad.id);
    if(!member?.userId||!squad)throw new Error('Missing member');
    seed.currentUserId=member.userId; squad.memberIds.push(member.userId); squad.memberRoles={...squad.memberRoles,[member.userId]:'member'};
    match.awaySquad=null; match.squadMatchSettings=null;
    const api=createMockApi(seed);
    expect((await api.getMatch(match.id)).viewer.canRemoveFromHistory).toBe(false);
    await expect(api.removeFromHistory(match.id)).rejects.toMatchObject({code:'forbidden'});
  });
});
