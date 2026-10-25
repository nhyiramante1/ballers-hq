import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { accounts, events, matchPlayers, matches, profiles, ratingHistory, ratings, referrals, squadMembers, squads, users, venues } from '@campus-ball/db';
import { and, eq, sql } from 'drizzle-orm';
import { revealRatings } from './service';
import { loadLatenessAudits, recomputeRevealedLateness } from './lateness';
import { createMatchService } from '../match/service';
import { loadPodiumCardData } from '../match/podium-card';
import { loadResultCardData } from '../match/result-card';
import { computePlayerRating, revealedDayScore, formatRating100, settledArrivalRating, LEGACY_LATENESS_RULES_VERSION, LATENESS_RULES_VERSION } from '@campus-ball/shared/rating';
import { backfillOwnerLateness, OWNER_LATENESS_MATCH_ID, OWNER_LATENESS_REASON } from './lateness-owner-backfill';
import { loadGameTeamCard } from '../match/team-of-the-game-card';
import { createPlayerService } from '../player/service';

describe('atomic lateness settlement in migrated PostgreSQL',()=>{
 let h:TestDatabase;
 beforeEach(async()=>{h??=await createTestDatabase();await h.reset();});
 afterAll(async()=>h?.close());
 async function seed(n=3,kind:'before_kickoff'|'walk_in'|'unknown'|'excused'|'arranged'='before_kickoff',id=crypto.randomUUID()){
  const now=new Date(),kickoff=new Date(now.getTime()-28*60*60_000),at=(min:number)=>new Date(kickoff.getTime()+min*60_000);
  const people=await h.db.insert(users).values(Array.from({length:n+1},(_,i)=>({id:crypto.randomUUID(),name:'Player '+i,email:crypto.randomUUID()+'@example.test'}))).returning();
  await h.db.insert(accounts).values(people.map(user=>({id:crypto.randomUUID(),userId:user.id,accountId:user.id,providerId:'google'})));
  await h.db.insert(profiles).values(people.map(user=>({userId:user.id,displayName:user.name!,visibility:'public' as const})));
  const [squad]=await h.db.insert(squads).values({name:'Late FC',normalizedHandle:crypto.randomUUID(),createdBy:people[1]!.id}).returning();
  await h.db.insert(squadMembers).values(people.map(user=>({squadId:squad!.id,userId:user.id})));
  const [venue]=await h.db.insert(venues).values({name:'Late Field',area:'Campus',lat:1,lng:1}).returning();
  const [match]=await h.db.insert(matches).values({id,slug:crypto.randomUUID(),squadId:squad!.id,hostId:people[1]!.id,venueId:venue!.id,kickoffAt:kickoff,durationMin:90,minPlayers:2,status:'completed',ratingsRevealAt:at(27*60)}).returning();
  const [player]=await h.db.insert(matchPlayers).values({matchId:match!.id,userId:people[0]!.id,isVerified:true,rsvp:'in',attendance:'late',checkedInAt:at(45),
   firstCommittedAt:kind==='unknown'?null:kind==='walk_in'?at(45):at(-60),commitmentTracked:kind!=='unknown',
   arrangedArrivalAt:kind==='arranged'?at(35):null,addedAfterFullTimeAt:kind==='excused'?at(200):null}).returning();
  await h.db.insert(ratings).values(people.slice(1).map(user=>({matchId:match!.id,raterId:user.id,rateeId:people[0]!.id,overall:87})));
  await h.db.insert(ratings).values({matchId:match!.id,raterId:people[0]!.id,rateeId:people[0]!.id,overall:99});
  const history=async()=>(await h.db.select().from(ratingHistory).where(eq(ratingHistory.matchId,match!.id)))[0]!;
  return{now,kickoff,at,people,match:match!,player:player!,history};
 }
 async function revealLegacy(f:Awaited<ReturnType<typeof seed>>) {
  const audit=settledArrivalRating({...f.player,kickoffAt:f.kickoff,rawEngineScore:87,raterCount:3,rulesVersion:LEGACY_LATENESS_RULES_VERSION});
  const after=computePlayerRating([{score:audit.adjustedEngineScore,raterCount:3}]);
  await h.db.insert(events).values({kind:'rating.lateness.applied',matchId:f.match.id,payload:{revision:1,players:{[f.people[0]!.id]:audit}}});
  await h.db.insert(ratingHistory).values({matchId:f.match.id,userId:f.people[0]!.id,matchScore:audit.adjustedEngineScore,raterCount:3,before:80,after});
  await h.db.update(profiles).set({rating:after}).where(eq(profiles.userId,f.people[0]!.id));
  await h.db.update(matches).set({ratingsRevealedAt:f.now,status:'settled'}).where(eq(matches.id,f.match.id));
  return audit;
 }
 it('returns day points privately, derives overall normally and preserves public revealed results',async()=>{
  const f=await seed();await revealRatings(h.db,{matchId:f.match.id,now:f.now});
  const id=f.people[0]!.id, service=createMatchService(h.db);
  const before=await service.get(f.match.id,id), history=await f.history();
  const podiumBefore=await loadPodiumCardData(h.db,f.match.slug,f.now);
  const resultBefore=await loadResultCardData(h.db,f.match.slug,f.now);
  await h.db.insert(referrals).values({referrerUserId:id,referredUserId:f.people[1]!.id,qualifiedAt:f.now});
  const after=await service.get(f.match.id,id);
  expect(after.ratingReceived).toMatchObject({status:'revealed',adjustment:{penalty:5,latenessRestored:2}});
  expect(revealedDayScore(after.ratingReceived)).toBeCloseTo(revealedDayScore(before.ratingReceived)!+2);
  const mine=await createPlayerService(h.db).getMine(id);
  expect(mine.recruiting).toMatchObject({qualifiedCount:1,restored:2});
  expect(mine.rating).toBe(Math.floor(computePlayerRating([{score:history.matchScore+2*49/80,raterCount:3}])));
  expect(after.dayRanking).toEqual(before.dayRanking);
  expect(after.recapRatings).toEqual(before.recapRatings);
  const podiumAfter=await loadPodiumCardData(h.db,f.match.slug,f.now);
  expect(podiumAfter?.players.map(p=>({id:p.id,day:p.dayRating,rank:p.rank,adjustment:p.adjustment})))
   .toEqual(podiumBefore?.players.map(p=>({id:p.id,day:p.dayRating,rank:p.rank,adjustment:p.adjustment})));
  expect((await loadResultCardData(h.db,f.match.slug,f.now))?.mvp?.dayRating).toBe(resultBefore?.mvp?.dayRating);
  expect(await f.history()).toEqual(history);
 });
 it('keeps the old five-minute rule through attendance and vouch-time corrections',async()=>{
  const f=await seed();await revealLegacy(f);
  for(const [minutes,penalty] of [[25,5],[9,2],[45,9],[60,10]]){
   await h.db.update(matchPlayers).set({checkedInAt:f.at(minutes!)}).where(eq(matchPlayers.id,f.player.id));
   await recomputeRevealedLateness(h.db,{matchId:f.match.id,reason:'Corrected vouched arrival'});
   expect((await loadLatenessAudits(h.db,f.match.id)).get(f.people[0]!.id)).toMatchObject({rulesVersion:LEGACY_LATENESS_RULES_VERSION,penalty});
   expect((await f.history()).matchScore).toBeCloseTo(87-penalty!*49/80);
  }
 });
 it('previews without writes, applies only the owner match, updates all cards, and retries safely',async()=>{
  const f=await seed(3,'before_kickoff',OWNER_LATENESS_MATCH_ID);await revealLegacy(f);
  await h.db.update(matchPlayers).set({team:'a',lineupPosition:'mid',lineupOrdinal:1}).where(eq(matchPlayers.id,f.player.id));
  await h.db.insert(matchPlayers).values({matchId:f.match.id,userId:f.people[1]!.id,rsvp:'in',isVerified:true,attendance:'present',checkedInAt:f.at(0),team:'b',lineupPosition:'mid',lineupOrdinal:1});
  await h.db.insert(ratings).values([f.people[0]!,f.people[2]!,f.people[3]!].map(user=>({matchId:f.match.id,raterId:user.id,rateeId:f.people[1]!.id,overall:80})));
  const other=await seed();const otherAudit=await revealLegacy(other),otherHistory=await other.history();
  // Deliberately insert history out of chronology, beyond the ten-match window.
  for(const [index,offset] of [-20,20,-19,19,-18,18,-17,17,-16,16,-15].entries()){
   const [game]=await h.db.insert(matches).values({...f.match,id:crypto.randomUUID(),slug:crypto.randomUUID(),kickoffAt:f.at(offset*24*60),ratingsRevealedAt:f.now}).returning();
   await h.db.insert(ratingHistory).values({matchId:game!.id,userId:f.people[0]!.id,matchScore:60+index,raterCount:3,before:80,after:80});
  }
  const before=await f.history();
  const versions=async()=>[(await loadPodiumCardData(h.db,f.match.slug,f.now))?.version,
   (await loadResultCardData(h.db,f.match.slug,f.now))?.version,(await loadGameTeamCard(h.db,f.match.slug))?.version];
  const oldVersions=await versions();
  const preview=await backfillOwnerLateness(h.db,{matchId:f.match.id});
  expect(preview).toMatchObject({apply:false,changed:0,players:[{old:{deduction:9},new:{deduction:5,rulesVersion:LATENESS_RULES_VERSION}}]});
  expect(await f.history()).toEqual(before);expect(await versions()).toEqual(oldVersions);
  expect((await h.db.select().from(events).where(eq(events.kind,'rating.lateness.corrected')))).toHaveLength(0);
  const applied=await backfillOwnerLateness(h.db,{matchId:f.match.id,apply:true});
  expect(applied.changed).toBe(1);expect(applied.players).toEqual(preview.players);
  const profile=(await h.db.select().from(profiles).where(eq(profiles.userId,f.people[0]!.id)))[0]!;
  expect(profile.rating).toBeCloseTo(preview.players[0]!.new.overall);
  expect((await f.history()).matchScore).toBeCloseTo(87-5*49/80);
  const newVersions=await versions();newVersions.forEach((version,i)=>{expect(version).toBeTruthy();expect(version).not.toBe(oldVersions[i]);});
  const corrections=await h.db.select().from(events).where(eq(events.kind,'rating.lateness.corrected'));
  expect(corrections).toHaveLength(1);expect(corrections[0]!.payload).toMatchObject({reason:OWNER_LATENESS_REASON,revision:2});
  expect((await backfillOwnerLateness(h.db,{matchId:f.match.id,apply:true})).changed).toBe(0);
  expect(await other.history()).toEqual(otherHistory);expect((await loadLatenessAudits(h.db,other.match.id)).get(other.people[0]!.id)).toEqual(otherAudit);
  await expect(backfillOwnerLateness(h.db,{matchId:other.match.id,apply:true})).rejects.toThrow('authorized');
  await h.db.update(matchPlayers).set({checkedInAt:f.at(25)}).where(eq(matchPlayers.id,f.player.id));
  await recomputeRevealedLateness(h.db,{matchId:f.match.id,reason:'Subsequent attendance correction'});
  expect((await loadLatenessAudits(h.db,f.match.id)).get(f.people[0]!.id)).toMatchObject({rulesVersion:LATENESS_RULES_VERSION,penalty:3});
 });
 it('rolls owner apply back if recording the correction fails',async()=>{
  const f=await seed(3,'before_kickoff',OWNER_LATENESS_MATCH_ID);const audit=await revealLegacy(f),before=await f.history();
  await h.db.execute(sql.raw("CREATE FUNCTION reject_owner_correction() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.kind = 'rating.lateness.corrected' THEN RAISE EXCEPTION 'controlled correction failure'; END IF; RETURN NEW; END $$"));
  await h.db.execute(sql.raw('CREATE TRIGGER reject_owner_correction BEFORE INSERT ON events FOR EACH ROW EXECUTE FUNCTION reject_owner_correction()'));
  try{
   await expect(backfillOwnerLateness(h.db,{matchId:f.match.id,apply:true})).rejects.toThrow();
   expect(await f.history()).toEqual(before);expect((await loadLatenessAudits(h.db,f.match.id)).get(f.people[0]!.id)).toEqual(audit);
   expect((await h.db.select().from(profiles).where(eq(profiles.userId,f.people[0]!.id)))[0]!.rating).toBe(before.after);
  }finally{await h.db.execute(sql.raw('DROP TRIGGER reject_owner_correction ON events'));await h.db.execute(sql.raw('DROP FUNCTION reject_owner_correction()'));}
 });
 it.each([3,6,12])('settles raw evidence and dynamic cap exactly once with %i non-self raters',async n=>{
  const f=await seed(n);await revealRatings(h.db,{matchId:f.match.id,now:f.now});
  const audit=(await loadLatenessAudits(h.db,f.match.id)).get(f.people[0]!.id)!;
  const ranking=(await createMatchService(h.db).get(f.match.id,f.people[0]!.id)).dayRanking;
  expect(ranking?.find(player=>player.isViewer)?.score).toBeCloseTo(audit.adjustedDayScore/10);
  const penalty=Math.min(5,6+12/n);expect(audit.rulesVersion).toBe(LATENESS_RULES_VERSION);expect(audit.penalty).toBeCloseTo(penalty);expect(audit.raterCount).toBe(n);expect(audit.rawEngineScore).toBe(87);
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
  expect(own).toMatchObject({status:'revealed',adjustment:{penalty:5,minutesLate:45,reason:'late'}});
  const ownScore=detail.dayRanking!.find(row=>row.isViewer)!.score!;
  expect(ownScore).toBeCloseTo(revealedDayScore(own)!/10);
  expect(formatRating100(ownScore,'ten')).toBe(formatRating100(revealedDayScore(own)));
  const audit=(await loadLatenessAudits(h.db,f.match.id)).get(f.people[0]!.id)!;
  const podium=await loadPodiumCardData(h.db,f.match.slug,f.now);expect(podium?.players[0]?.dayRating).toBeCloseTo(audit.adjustedDayScore/10);
  expect(podium?.players[0]?.adjustment?.penalty).toBe(5);
  const result=await loadResultCardData(h.db,f.match.slug,f.now);expect(result?.mvp?.dayRating).toBeCloseTo(audit.adjustedDayScore/10);
 });
 it('ranks the settled day score above a higher raw score that was reduced for lateness',async()=>{
  const f=await seed();
  const [onTime]=await h.db.insert(matchPlayers).values({matchId:f.match.id,userId:f.people[1]!.id,rsvp:'in',isVerified:true,attendance:'present',checkedInAt:f.at(0),firstCommittedAt:f.at(-30),commitmentTracked:true}).returning();
  await h.db.insert(ratings).values([f.people[0]!,f.people[2]!,f.people[3]!].map(user=>({matchId:f.match.id,raterId:user.id,rateeId:f.people[1]!.id,overall:86})));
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
  expect((await f.history()).matchScore).toBeCloseTo(87-1*49/80);
  const corrected=(await loadLatenessAudits(h.db,f.match.id)).get(f.people[0]!.id)!;expect(corrected.penalty).toBe(1);
  expect((await loadPodiumCardData(h.db,f.match.slug,f.now))?.version).not.toBe(before?.version);
  expect(await recomputeRevealedLateness(h.db,{matchId:f.match.id,reason:'Retry correction',now:f.now})).toBe(0);
  expect((await h.db.select().from(events).where(eq(events.kind,'rating.lateness.corrected')))).toHaveLength(1);
 });
});
