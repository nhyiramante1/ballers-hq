import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { createConcurrentTestDatabase,type ConcurrentTestDatabase } from '@campus-ball/db/concurrency-testing';
import { events,matchPlayers,matches,profiles,ratingHistory,ratings,squads,users,venues } from '@campus-ball/db';
import { eq } from 'drizzle-orm';
import { revealRatings } from './service';
import { loadLatenessAudits } from './lateness';

describe('concurrent lateness reveals on separate PostgreSQL connections',()=>{
 let h:ConcurrentTestDatabase;
 beforeAll(async()=>{h=await createConcurrentTestDatabase();});afterAll(async()=>h?.close());
 it('charges once when two workers reveal the same match',async()=>{
  const a=h.client(),b=h.client(),db=a.db,now=new Date(),kickoff=new Date(now.getTime()-28*60*60_000);
  const people=await db.insert(users).values(Array.from({length:4},(_,i)=>({id:crypto.randomUUID(),name:'Race '+i,email:crypto.randomUUID()+'@example.test'}))).returning();
  await db.insert(profiles).values(people.map(user=>({userId:user.id,displayName:user.name!})));
  const [squad]=await db.insert(squads).values({name:'Race FC',normalizedHandle:crypto.randomUUID(),createdBy:people[1]!.id}).returning();
  const [venue]=await db.insert(venues).values({name:'Race pitch',area:'Campus',lat:1,lng:1}).returning();
  const [match]=await db.insert(matches).values({slug:crypto.randomUUID(),squadId:squad!.id,hostId:people[1]!.id,venueId:venue!.id,kickoffAt:kickoff,durationMin:90,minPlayers:2,status:'completed',ratingsRevealAt:new Date(now.getTime()-60_000)}).returning();
  await db.insert(matchPlayers).values({matchId:match!.id,userId:people[0]!.id,rsvp:'in',isVerified:true,attendance:'late',checkedInAt:new Date(kickoff.getTime()+45*60_000),firstCommittedAt:new Date(kickoff.getTime()-60_000),commitmentTracked:true});
  await db.insert(ratings).values(people.slice(1).map(user=>({matchId:match!.id,raterId:user.id,rateeId:people[0]!.id,overall:87})));
  const results=await Promise.all([revealRatings(a.db,{matchId:match!.id,now}),revealRatings(b.db,{matchId:match!.id,now})]);
  expect(results.map(result=>result.status).sort()).toEqual(['already_revealed','revealed']);
  const history=await db.select().from(ratingHistory).where(eq(ratingHistory.matchId,match!.id));expect(history).toHaveLength(1);expect(history[0]!.matchScore).toBeCloseTo(87-5*49/80);
  expect((await db.select().from(events).where(eq(events.kind,'rating.lateness.applied')))).toHaveLength(1);
  expect((await loadLatenessAudits(db,match!.id)).get(people[0]!.id)?.penalty).toBe(5);
 });
});
