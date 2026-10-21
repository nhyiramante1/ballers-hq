import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { accounts, events, matchPlayers, matches, profiles, ratingHistory, ratings, squadMembers, squads, users, venues } from '@campus-ball/db';
import { and, eq, sql } from 'drizzle-orm';
import { revealRatings } from './service';
import { loadLatenessAudits, recomputeRevealedLateness } from './lateness';
import { createMatchService } from '../match/service';
import { loadPodiumCardData } from '../match/podium-card';
import { loadResultCardData } from '../match/result-card';
import { computePlayerRating, revealedDayScore, formatRating100 } from '@campus-ball/shared/rating';

describe('atomic lateness settlement in migrated PostgreSQL',()=>{
 let h:TestDatabase;
 beforeEach(async()=>{h??=await createTestDatabase();await h.reset();});
 afterAll(async()=>h?.close());
 async function seed(n=3,kind:'before_kickoff'|'walk_in'|'unknown'|'excused'|'arranged'='before_kickoff'){
  const now=new Date(),kickoff=new Date(now.getTime()-28*60*60_000),at=(min:number)=>new Date(kickoff.getTime()+min*60_000);
  const people=await h.db.insert(users).values(Array.from({length:n+1},(_,i)=>({id:crypto.randomUUID(),name:'Player '+i,email:crypto.randomUUID()+'@example.test'}))).returning();
  await h.db.insert(accounts).values(people.map(user=>({id:crypto.randomUUID(),userId:user.id,accountId:user.id,providerId:'google'})));
  await h.db.insert(profiles).values(people.map(user=>({userId:user.id,displayName:user.name!,visibility:'public' as const})));
  const [squad]=await h.db.insert(squads).values({name:'Late FC',normalizedHandle:crypto.randomUUID(),createdBy:people[1]!.id}).returning();
  await h.db.insert(squadMembers).values(people.map(user=>({squadId:squad!.id,userId:user.id})));
  const [venue]=await h.db.insert(venues).values({name:'Late Field',area:'Campus',lat:1,lng:1}).returning();
  const [match]=await h.db.insert(matches).values({slug:crypto.randomUUID(),squadId:squad!.id,hostId:people[1]!.id,venueId:venue!.id,kickoffAt:kickoff,durationMin:90,minPlayers:2,status:'completed',ratingsRevealAt:at(27*60)}).returning();
  const [player]=await h.db.insert(matchPlayers).values({matchId:match!.id,userId:people[0]!.id,isVerified:true,rsvp:'in',attendance:'late',checkedInAt:at(45),
   firstCommittedAt:kind==='unknown'?null:kind==='walk_in'?at(45):at(-60),commitmentTracked:kind!=='unknown',
   arrangedArrivalAt:kind==='arranged'?at(35):null,addedAfterFullTimeAt:kind==='excused'?at(200):null}).returning();
  await h.db.insert(ratings).values(people.slice(1).map(user=>({matchId:match!.id,raterId:user.id,rateeId:people[0]!.id,overall:87})));
  await h.db.insert(ratings).values({matchId:match!.id,raterId:people[0]!.id,rateeId:people[0]!.id,overall:99});
  const history=async()=>(await h.db.select().from(ratingHistory).where(eq(ratingHistory.matchId,match!.id)))[0]!;
  return{now,kickoff,at,people,match:match!,player:player!,history};
 }
 it.each([3,6,12])('settles raw evidence and dynamic cap exactly once with %i non-self raters',async n=>{
  const f=await seed(n);await revealRatings(h.db,{matchId:f.match.id,now:f.now});
  const audit=(await loadLatenessAudits(h.db,f.match.id)).get(f.people[0]!.id)!;
  const ranking=(await createMatchService(h.db).get(f.match.id,f.people[0]!.id)).dayRanking;
  expect(ranking?.find(player=>player.isViewer)?.score).toBeCloseTo(audit.adjustedDayScore/10);
  const penalty=Math.min(9,6+12/n);expect(audit.penalty).toBeCloseTo(penalty);expect(audit.raterCount).toBe(n);expect(audit.rawEngineScore).toBe(87);
  expect(audit.evidence).toMatchObject({commitment:'before_kickoff',arrivalAt:f.at(45).toISOString()});
  expect((await f.history()).matchScore).toBeCloseTo(87-penalty*49/80);
  const [profile]=await h.db.select().from(profiles).where(eq(profiles.userId,f.people[0]!.id));
  expect(profile!.rating).toBeCloseTo(computePlayerRating([{score:87-penalty*49/80,raterCount:n}]));
  const first=await f.history();expect((await revealRatings(h.db,{matchId:f.match.id,now:f.now})).status).toBe('already_revealed');expect(await f.history()).toEqual(first);
  expect((await h.db.select().from(events).where(and(eq(events.matchId,f.match.id),eq(events.kind,'rating.lateness.applied'))))).toHaveLength(1);
  expect((await h.db.select().from(ratings)).map(row=>row.overall).sort()).toEqual([...Array(n).fill(87),99]);
 });
 it.each(['walk_in','unknown','excused','arranged'] as const)('preserves a %s player without a lateness deduction',async kind=>{
  const f=await seed(3,kind);await revealRatings(h.db,{matchId:f.match.id,now:f.now});
  expect((await f.history()).matchScore).toBe(87);
  expect((await loadLatenessAudits(h.db,f.match.id)).get(f.people[0]!.id)?.penalty).toBe(0);
 });
 it('keeps adjustment, raw score and evidence private below quorum and before reveal',async()=>{
  const f=await seed(2),service=createMatchService(h.db);
  expect((await service.get(f.match.id,f.people[0]!.id)).ratingReceived).toEqual({status:'pending'});
  await revealRatings(h.db,{matchId:f.match.id,now:f.now});
  expect((await service.get(f.match.id,f.people[0]!.id)).ratingReceived).toEqual({status:'not_enough'});
  expect((await f.history()).matchScore).toBe(87);
 });
 it('projects one adjusted result to the personal/Home API, podium and result image data',async()=>{
  const f=await seed();await revealRatings(h.db,{matchId:f.match.id,now:f.now});
  const detail=await createMatchService(h.db).get(f.match.id,f.people[0]!.id);
  const own=detail.ratingReceived;
  expect(own).toMatchObject({status:'revealed',adjustment:{penalty:9,minutesLate:45,reason:'late'}});
  const ownScore=detail.dayRanking!.find(row=>row.isViewer)!.score!;
  expect(ownScore).toBeCloseTo(revealedDayScore(own)!/10);
  expect(formatRating100(ownScore,'ten')).toBe(formatRating100(revealedDayScore(own)));
  const audit=(await loadLatenessAudits(h.db,f.match.id)).get(f.people[0]!.id)!;
  const podium=await loadPodiumCardData(h.db,f.match.slug,f.now);expect(podium?.players[0]?.dayRating).toBeCloseTo(audit.adjustedDayScore/10);
  expect(podium?.players[0]?.adjustment?.penalty).toBe(9);
  const result=await loadResultCardData(h.db,f.match.slug,f.now);expect(result?.mvp?.dayRating).toBeCloseTo(audit.adjustedDayScore/10);
 });
 it('ranks the settled day score above a higher raw score that was reduced for lateness',async()=>{
  const f=await seed();
  const [onTime]=await h.db.insert(matchPlayers).values({matchId:f.match.id,userId:f.people[1]!.id,rsvp:'in',isVerified:true,attendance:'present',checkedInAt:f.at(0),firstCommittedAt:f.at(-30),commitmentTracked:true}).returning();
  await h.db.insert(ratings).values([f.people[0]!,f.people[2]!,f.people[3]!].map(user=>({matchId:f.match.id,raterId:user.id,rateeId:f.people[1]!.id,overall:85})));
  await revealRatings(h.db,{matchId:f.match.id,now:f.now});
  const podium=await loadPodiumCardData(h.db,f.match.slug,f.now);
  expect(podium?.players.map(player=>player.id)).toEqual([onTime!.id,f.player.id]);
  expect(podium?.players[0]?.dayRating).toBeGreaterThan(podium!.players[1]!.dayRating!);
  expect((await loadResultCardData(h.db,f.match.slug,f.now))?.mvp?.name).toBe('Player 1');
 });
 it('rolls the complete reveal back when the final match write fails',async()=>{
  const f=await seed();
  await h.db.execute(sql.raw("CREATE FUNCTION reject_lateness_reveal() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'controlled reveal failure'; END $$"));
  await h.db.execute(sql.raw('CREATE TRIGGER reject_lateness_reveal BEFORE UPDATE ON matches FOR EACH ROW EXECUTE FUNCTION reject_lateness_reveal()'));
  try{await expect(revealRatings(h.db,{matchId:f.match.id,now:f.now})).rejects.toThrow();
   expect(await f.history()).toBeUndefined();expect((await loadLatenessAudits(h.db,f.match.id)).size).toBe(0);
   expect((await h.db.select().from(profiles).where(eq(profiles.userId,f.people[0]!.id)))[0]?.rating).toBe(80);
  }finally{await h.db.execute(sql.raw('DROP TRIGGER reject_lateness_reveal ON matches'));await h.db.execute(sql.raw('DROP FUNCTION reject_lateness_reveal()'));}
 });
 it('audits a corrected arrival from its raw aggregate, changes the share version and is idempotent',async()=>{
  const f=await seed();await revealRatings(h.db,{matchId:f.match.id,now:f.now});
  const before=await loadPodiumCardData(h.db,f.match.slug,f.now);
  await h.db.update(matchPlayers).set({checkedInAt:f.at(10)}).where(eq(matchPlayers.id,f.player.id));
  expect(await recomputeRevealedLateness(h.db,{matchId:f.match.id,actorId:f.people[1]!.id,reason:'Corrected arrival',now:f.now})).toBe(1);
  expect((await f.history()).matchScore).toBeCloseTo(87-2*49/80);
  const corrected=(await loadLatenessAudits(h.db,f.match.id)).get(f.people[0]!.id)!;expect(corrected.penalty).toBe(2);
  expect((await loadPodiumCardData(h.db,f.match.slug,f.now))?.version).not.toBe(before?.version);
  expect(await recomputeRevealedLateness(h.db,{matchId:f.match.id,reason:'Retry correction',now:f.now})).toBe(0);
  expect((await h.db.select().from(events).where(eq(events.kind,'rating.lateness.corrected')))).toHaveLength(1);
 });
});
