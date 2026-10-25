import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { matchPlayers, matches, users, profiles, squads, squadMembers, venues } from '@campus-ball/db';
import { eq, and } from 'drizzle-orm';
import { setRsvp } from './rsvp';
import { addPlayer } from './add-player';
import { checkIn } from './check-in';
import { vouchAttendance } from './attendance';
import { loadMatchForUpdate } from './repository';
import { countsAsConfirmed } from './state';
import { createMatchService } from './service';

describe('fair arrivals against migrated PostgreSQL', () => {
  let h: TestDatabase;
  beforeEach(async()=>{h ??= await createTestDatabase();await h.reset();});
  afterAll(async()=>h?.close());
  async function seed(){
    const people=await h.db.insert(users).values(['Host','Member','Manager','Peer'].map(name=>({id:crypto.randomUUID(),name,email:crypto.randomUUID()+'@example.com'}))).returning();
    await h.db.insert(profiles).values(people.map(u=>({userId:u.id,displayName:u.name!})));
    const [squad]=await h.db.insert(squads).values({name:'Arrival FC',normalizedHandle:crypto.randomUUID(),createdBy:people[0].id}).returning();
    await h.db.insert(squadMembers).values(people.map((u,i)=>({squadId:squad.id,userId:u.id,role:i===2?'manager' as const:'member' as const})));
    const [venue]=await h.db.insert(venues).values({name:'Pitch',area:'Campus',lat:1,lng:1}).returning();
    const kickoff=new Date(Date.now()+60*60_000);const at=(m:number)=>new Date(kickoff.getTime()+m*60_000);
    const [match]=await h.db.insert(matches).values({slug:crypto.randomUUID(),squadId:squad.id,hostId:people[0].id,venueId:venue.id,kickoffAt:kickoff,durationMin:180,minPlayers:10,status:'filling',ratingsRevealAt:at(24*60+180)}).returning();
    await h.db.insert(matchPlayers).values({matchId:match.id,userId:people[0].id,rsvp:'in',isVerified:true,firstCommittedAt:at(-60),commitmentTracked:true});
    const row=async(id:string)=>(await h.db.select().from(matchPlayers).where(and(eq(matchPlayers.matchId,match.id),eq(matchPlayers.userId,id))))[0];
    return {people,squad,match,kickoff,at,row};
  }
  it('validates the declaration cutoff atomically and excludes later players from lock until arrival', async()=>{
    const f=await seed(),member=f.people[1].id;
    await setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',arrangedArrivalAt:f.at(60).toISOString(),now:f.at(-30)});
    expect(await f.row(member)).toMatchObject({firstCommittedAt:f.at(-30),arrangedArrivalAt:f.at(60),team:null});
    const loaded=await loadMatchForUpdate(h.db,f.match.id);expect(loaded.players.filter(countsAsConfirmed)).toHaveLength(1);
    await expect(setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',arrangedArrivalAt:f.at(61).toISOString(),now:new Date(f.at(-30).getTime()+1)})).rejects.toMatchObject({code:'validation_failed'});
    expect((await f.row(member)).arrangedArrivalAt).toEqual(f.at(60));
    await addPlayer(h.db,{matchId:f.match.id,hostId:f.people[0].id,userId:member,now:f.at(60)});
    expect(await f.row(member)).toMatchObject({firstCommittedAt:f.at(-30),checkedInAt:f.at(60),attendance:'present'});
    expect((await loadMatchForUpdate(h.db,f.match.id)).players.filter(countsAsConfirmed)).toHaveLength(2);
  });
  it('records a walk-in arrival without late classification and never rewrites it on retry', async()=>{
    const f=await seed(),member=f.people[1].id;
    await setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',now:f.at(20)});
    await setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',now:f.at(25)});
    expect(await f.row(member)).toMatchObject({firstCommittedAt:f.at(20),checkedInAt:f.at(20),attendance:'present'});
  });
  it('keeps an original pre-kickoff pledge through out and rejoin, rather than inventing a walk-in', async()=>{
    const f=await seed(),member=f.people[1].id;
    for(const [requested,time] of [['in',-60],['out',-50],['in',20]] as const) await setRsvp(h.db,{matchId:f.match.id,userId:member,requested,now:f.at(time)});
    expect(await f.row(member)).toMatchObject({firstCommittedAt:f.at(-60),checkedInAt:null});
  });
  it.each([-61, -60])('resets a qualifying Out at %s minutes and clears the old arranged ETA', async out => {
    const f = await seed(), member = f.people[1].id;
    await setRsvp(h.db, { matchId: f.match.id, userId: member, requested: 'in', arrangedArrivalAt: f.at(30).toISOString(), now: f.at(-180) });
    await setRsvp(h.db, { matchId: f.match.id, userId: member, requested: 'out', now: f.at(out) });
    expect(await f.row(member)).toMatchObject({ firstCommittedAt: null, arrangedArrivalAt: null, commitmentTracked: true });
    await setRsvp(h.db, { matchId: f.match.id, userId: member, requested: 'in', now: f.at(60) });
    expect(await f.row(member)).toMatchObject({ firstCommittedAt: f.at(60), arrangedArrivalAt: null, attendance: 'present' });
  });
  it.each([-59, 1])('does not erase the original commitment after a late Out at %s minutes', async out => {
    const f = await seed(), member = f.people[1].id;
    for (const [requested, minutes] of [['in', -180], ['out', out], ['in', 60]] as const)
      await setRsvp(h.db, { matchId: f.match.id, userId: member, requested, now: f.at(minutes) });
    expect(await f.row(member)).toMatchObject({ firstCommittedAt: f.at(-180), checkedInAt: null });
  });
  it('starts a fresh pre-kickoff commitment rather than exempting all subsequent arrivals', async () => {
    const f = await seed(), member = f.people[1].id;
    for (const [requested, minutes] of [['in', -180], ['out', -90], ['in', -30]] as const)
      await setRsvp(h.db, { matchId: f.match.id, userId: member, requested, now: f.at(minutes) });
    expect(await f.row(member)).toMatchObject({ firstCommittedAt: f.at(-30), checkedInAt: null });
  });
  it('allows controller additions hours after full time, keeps earliest arrival, and closes at reveal', async()=>{
    const f=await seed(),member=f.people[1].id;
    await h.db.update(matches).set({endedAt:f.at(40),status:'completed'}).where(eq(matches.id,f.match.id));
    await addPlayer(h.db,{matchId:f.match.id,hostId:f.people[2].id,userId:member,now:f.at(200)});
    await addPlayer(h.db,{matchId:f.match.id,hostId:f.people[2].id,userId:member,now:f.at(201)});
    expect(await f.row(member)).toMatchObject({checkedInAt:f.at(200),addedAfterFullTimeAt:f.at(200),attendance:'present'});
    await h.db.update(matches).set({ratingsRevealedAt:f.at(210)}).where(eq(matches.id,f.match.id));
    await expect(addPlayer(h.db,{matchId:f.match.id,hostId:f.people[2].id,name:'Too late',now:f.at(211)})).rejects.toMatchObject({code:'rsvp_closed'});
  });
  it('permits managers without roster rows and checked-in peers to vouch, but refuses unchecked peers', async()=>{
    const f=await seed(),member=f.people[1].id;
    await setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',now:f.at(-60)});
    const subject=await f.row(member);
    await expect(vouchAttendance(h.db,{matchId:f.match.id,playerId:subject.id,reporterId:f.people[3].id,now:f.at(10)})).rejects.toMatchObject({code:'forbidden'});
    await vouchAttendance(h.db,{matchId:f.match.id,playerId:subject.id,reporterId:f.people[2].id,now:f.at(11)});
    expect(await f.row(member)).toMatchObject({checkedInAt:f.at(0),attendance:'present'});
    const detail=await createMatchService(h.db).get(f.match.id,f.people[0].id);
    expect(detail.players.find(p=>p.id===subject.id)?.attendanceVouchedBy).toMatchObject({userId:f.people[2].id,at:f.at(11).toISOString()});
  });
  it('allows an arranged player to check in and uses the promised arrival allowance', async()=>{
    const f=await seed(), member=f.people[1].id;
    await setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',arrangedArrivalAt:f.at(40).toISOString(),now:f.at(-40)});
    await checkIn(h.db,{matchId:f.match.id,userId:member,input:{lat:1,lng:1,accuracyM:1},now:f.at(50)});
    expect(await f.row(member)).toMatchObject({checkedInAt:f.at(50),attendance:'present',firstCommittedAt:f.at(-40)});
    expect((await loadMatchForUpdate(h.db,f.match.id)).players.filter(countsAsConfirmed)).toHaveLength(2);
  });
  it('allows a checked-in ordinary peer, refuses self-vouching, and keeps the first arrival on retry', async()=>{
    const f=await seed(),member=f.people[1].id,peer=f.people[3].id;
    await setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',now:f.at(-60)});
    await setRsvp(h.db,{matchId:f.match.id,userId:peer,requested:'in',now:f.at(5)});
    const subject=await f.row(member);
    await vouchAttendance(h.db,{matchId:f.match.id,playerId:subject.id,reporterId:peer,arrivedAt:f.at(4),now:f.at(6)});
    await vouchAttendance(h.db,{matchId:f.match.id,playerId:subject.id,reporterId:peer,arrivedAt:f.at(8),now:f.at(9)});
    expect(await f.row(member)).toMatchObject({checkedInAt:f.at(4),attendance:'late'});
    await expect(vouchAttendance(h.db,{matchId:f.match.id,playerId:(await f.row(peer)).id,reporterId:peer,now:f.at(9)})).rejects.toMatchObject({code:'forbidden'});
  });
  it('tracks a new Out row but leaves an untracked legacy row unknown', async()=>{
    const f=await seed(),member=f.people[1].id,peer=f.people[3].id;
    await setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'out',now:f.at(-40)});
    await setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',now:f.at(20)});
    expect(await f.row(member)).toMatchObject({firstCommittedAt:f.at(20),checkedInAt:f.at(20),commitmentTracked:true});
    await h.db.insert(matchPlayers).values({matchId:f.match.id,userId:peer,rsvp:'out'});
    await setRsvp(h.db,{matchId:f.match.id,userId:peer,requested:'in',now:f.at(20)});
    expect(await f.row(peer)).toMatchObject({firstCommittedAt:null,checkedInAt:null,commitmentTracked:false});
  });
  it('clears existing pitch placement when declaring an ETA and refuses changing it after the cutoff', async()=>{
    const f=await seed(),member=f.people[1].id;
    await setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',now:f.at(-60)});
    await h.db.update(matchPlayers).set({team:'a',lineupPosition:'gk',lineupOrdinal:1}).where(eq(matchPlayers.id,(await f.row(member)).id));
    await setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',arrangedArrivalAt:f.at(20).toISOString(),now:f.at(-40)});
    expect(await f.row(member)).toMatchObject({team:null,lineupPosition:null,lineupOrdinal:null});
    await expect(setRsvp(h.db,{matchId:f.match.id,userId:member,requested:'in',arrangedArrivalAt:null,now:f.at(-20)})).rejects.toMatchObject({code:'validation_failed'});
    expect((await f.row(member)).arrangedArrivalAt).toEqual(f.at(20));
  });
  it('labels additions after the scheduled end even when no explicit end event was recorded', async()=>{
    const f=await seed();
    await addPlayer(h.db,{matchId:f.match.id,hostId:f.people[2].id,userId:f.people[1].id,now:f.at(200)});
    expect(await f.row(f.people[1].id)).toMatchObject({addedAfterFullTimeAt:f.at(200),attendance:'present'});
  });

});
