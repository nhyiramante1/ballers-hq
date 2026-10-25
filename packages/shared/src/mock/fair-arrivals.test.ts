import { describe, expect, it } from 'vitest';
import { createMockApi, createReviewFixtureState } from './index';
const now=new Date('2026-10-20T19:00:00Z');
function world(){
 const seed=createReviewFixtureState(now),match=seed.matches.find(m=>m.slug==='review-squad-upcoming')!;
 match.kickoffAt=new Date(now.getTime()+90*60_000).toISOString();
 match.durationMin=180;
 const viewer=match.players.find(p=>p.userId===seed.currentUserId)!;
 viewer.firstCommittedAt=now.toISOString();viewer.commitment='before_kickoff';viewer.checkedInAt=null;viewer.attendance='unknown';
 return {seed,match,viewer,api:createMockApi(seed)};
}
describe('mock fair arrivals parity',()=>{
 it.each([-61, -60, -59, 1])('uses the same timely-withdrawal boundary at %s minutes', async out => {
  const {api,match,viewer}=world();
  const at=(min:number)=>new Date(Date.parse(match.kickoffAt)+min*60_000);
  api.advanceTo(at(out));
  await api.setRsvp(match.id,{rsvp:'out'});
  api.advanceTo(at(60));
  const joined=await api.setRsvp(match.id,{rsvp:'in'});
  expect(joined.players.find(player=>player.id===viewer.id)).toMatchObject(out<=-60
    ? {firstCommittedAt:at(60).toISOString(),commitment:'walk_in',attendance:'present'}
    : {firstCommittedAt:now.toISOString(),commitment:'before_kickoff',checkedInAt:null});
 });
 it('separates arranged arrivals from lock and pitch, then permits the actual check-in',async()=>{
  const {api,match,viewer}=world();
  const eta=new Date(Date.parse(match.kickoffAt)+30*60_000).toISOString();
  const before=await api.getMatch(match.id);
  const declared=await api.setRsvp(match.id,{rsvp:'in',arrangedArrivalAt:eta});
  expect(declared.counts.confirmed).toBe(before.counts.confirmed-1);
  expect(declared.counts.comingLater).toBe(1);
  expect(declared.players.find(p=>p.id===viewer.id)).toMatchObject({team:null,lineupSlot:null,arrangedArrivalAt:eta});
  api.advanceTo(new Date(Date.parse(eta)+10*60_000));
  const current=await api.getMatch(match.id);expect(current.viewer.canCheckIn).toBe(true);
  const arrived=await api.checkIn(match.id,{lat:match.venue.lat,lng:match.venue.lng,accuracyM:1});
  expect(arrived.players.find(p=>p.id===viewer.id)?.attendance).toBe('present');
  expect(arrived.counts.comingLater).toBe(0);
 });
 it('does not reset the declaration or original commitment through retries',async()=>{
  const {api,match,viewer}=world();const eta=new Date(Date.parse(match.kickoffAt)+30*60_000).toISOString();
  await api.setRsvp(match.id,{rsvp:'in',arrangedArrivalAt:eta});
  api.advanceTo(new Date(Date.parse(match.kickoffAt)-29*60_000));
  await expect(api.setRsvp(match.id,{rsvp:'in',arrangedArrivalAt:null})).rejects.toMatchObject({code:'validation_failed'});
  const current=await api.setRsvp(match.id,{rsvp:'in'});
  expect(current.players.find(p=>p.id===viewer.id)).toMatchObject({firstCommittedAt:now.toISOString(),arrangedArrivalAt:eta});
 });
 it('records first-time arrivals as walk-ins and keeps the first timestamp on retry',async()=>{
  const {seed,match}=world();match.players=match.players.filter(p=>p.userId!==seed.currentUserId);match.hostId=match.players[0]!.userId!;
  const api=createMockApi(seed);const arrival=new Date(Date.parse(match.kickoffAt)+10*60_000);api.advanceTo(arrival);
  const first=await api.setRsvp(match.id,{rsvp:'in',squadId:match.squad.id});api.advanceTo(new Date(arrival.getTime()+60_000));
  const again=await api.setRsvp(match.id,{rsvp:'in'});
  expect(again.players.find(p=>p.userId===seed.currentUserId)).toMatchObject({commitment:'walk_in',checkedInAt:arrival.toISOString(),attendance:'present'});
  expect(first.counts.checkedIn).toBe(again.counts.checkedIn);
 });
 it('allows evening additions and stops after reveal',async()=>{
  const {seed,match}=world();match.hostId=seed.currentUserId;match.endedAt=new Date(now.getTime()-2*60*60_000).toISOString();match.kickoffAt=new Date(now.getTime()-4*60*60_000).toISOString();match.status='completed';
  const api=createMockApi(seed);const added=await api.addPlayer(match.id,{name:'Evening Guest'});
  expect(added.players.find(p=>p.displayName==='Evening Guest')).toMatchObject({addedAfterFullTimeAt:now.toISOString(),attendance:'present'});
  api.advanceTo(new Date(now.getTime()+25*60*60_000));
  await expect(api.addPlayer(match.id,{name:'Closed Guest'})).rejects.toMatchObject({code:'rsvp_closed'});
 });
});
