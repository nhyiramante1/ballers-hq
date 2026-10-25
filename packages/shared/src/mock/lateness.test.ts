import { describe,expect,it } from 'vitest';
import { createMockApi,createReviewFixtureState } from './index';
const now=new Date('2026-10-21T22:00Z');
function world(n=3){
 const seed=createReviewFixtureState(now),match=seed.matches.find(row=>row.slug==='review-squad-completed')!;
 const kickoff=new Date(now.getTime()-28*60*60_000),at=(min:number)=>new Date(kickoff.getTime()+min*60_000).toISOString();
 match.kickoffAt=kickoff.toISOString();match.durationMin=90;match.endedAt=at(90);match.status='completed';
 delete seed.ratingsRevealedAt[match.id];
 const own=match.players.find(row=>row.userId===seed.currentUserId)!;own.checkedInAt=at(45);own.attendance='late';own.firstCommittedAt=at(-60);
 seed.ratings=seed.ratings.filter(row=>row.matchId!==match.id);
 seed.ratings.push(...match.players.filter(row=>row.userId&&row.userId!==seed.currentUserId).slice(0,n).map(row=>({matchId:match.id,raterId:row.userId!,rateeId:seed.currentUserId,stars:4,overall:87})));
 return{seed,match,own,at,api:createMockApi(seed)};
}
describe('mock lateness reveal parity',()=>{
 it.each([[2,0],[5,0],[6,1],[9,1],[11,2],[25,3],[45,5],[60,6]])('new mock reveals use the v3 five-free-minutes schedule at %i minutes',async(minutes,penalty)=>{
  const f=world();f.own.checkedInAt=f.at(minutes);const api=createMockApi(f.seed);
  await api.revealRatings(f.match.id);
  expect(api.listLatenessAudits(f.match.id)[f.seed.currentUserId]).toMatchObject({rulesVersion:'2026-10-25-v3',penalty});
 });
 it('settles and projects once, preserving raw ballots and current rating on retry',async()=>{
  const {api,match,seed}=world();const ballots=api.listRatings();
  await api.revealRatings(match.id);const result=(await api.getMatch(match.id)).ratingReceived;
  expect(result).toMatchObject({status:'revealed',adjustment:{penalty:5,minutesLate:45,reason:'late'}});
  const audit=api.listLatenessAudits(match.id)[seed.currentUserId];expect(audit?.rawEngineScore).toBe(87);
  const first=(await api.me()).rating;await api.revealRatings(match.id);expect((await api.me()).rating).toBe(first);expect(api.listRatings()).toEqual(ballots);
 });
 it('keeps sub-quorum adjustments private',async()=>{
  const{api,match}=world(2);await api.revealRatings(match.id);expect((await api.getMatch(match.id)).ratingReceived).toEqual({status:'not_enough'});
 });
 it('honours an arranged ETA plus ten minutes and excludes walk-ins',async()=>{
  const f=world();f.own.arrangedArrivalAt=f.at(35);const arranged=createMockApi(f.seed);await arranged.revealRatings(f.match.id);
  expect(arranged.listLatenessAudits(f.match.id)[f.seed.currentUserId]?.penalty).toBe(0);
  f.own.arrangedArrivalAt=null;f.own.firstCommittedAt=f.at(45);const walk=createMockApi(f.seed);await walk.revealRatings(f.match.id);
  expect(walk.listLatenessAudits(f.match.id)[f.seed.currentUserId]?.reason).toBe('walk_in');
 });
 it('leaves legacy revealed fixtures without a new retroactive deduction',async()=>{
  const f=world();f.seed.ratingsRevealedAt[f.match.id]=now.toISOString();const api=createMockApi(f.seed);await api.revealRatings(f.match.id);
  expect(api.listLatenessAudits(f.match.id)).toEqual({});expect((await api.getMatch(f.match.id)).ratingReceived).not.toHaveProperty('adjustment');
 });
});
