import { matches, matchPlayers, profiles, squadMembers, squads, users, venues, type Db } from '@campus-ball/db';
export async function historyRemovalWorld(db: Db, now: Date, cancelled = true) {
  const people = await db.insert(users).values(['Host','Owner','Manager','Member','Organiser'].map(name => ({
    id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.test`,
  }))).returning();
  const [host, owner, manager, member, organiser] = people;
  if (!host || !owner || !manager || !member || !organiser) throw new Error('Missing test users');
  await db.insert(profiles).values(people.map(user => ({ userId: user.id, displayName: user.name ?? 'Player' })));
  const [squad] = await db.insert(squads).values({ name:'History FC', normalizedHandle: crypto.randomUUID(), createdBy: owner.id }).returning();
  const [venue] = await db.insert(venues).values({ name:'Phi Chi Field', area:'Campus', lat:1, lng:1 }).returning();
  if (!squad || !venue) throw new Error('Missing squad/venue');
  await db.insert(squadMembers).values(people.map(user => ({ squadId: squad.id, userId: user.id,
    role: user.id === owner.id ? 'owner' as const : user.id === manager.id ? 'manager' as const : 'member' as const })));
  const [match] = await db.insert(matches).values({ squadId:squad.id, hostId:host.id, venueId:venue.id, slug:crypto.randomUUID(),
    kickoffAt:new Date(now.getTime()-96*60*60_000), durationMin:90, minPlayers:2,
    cancelledAt:cancelled ? new Date(now.getTime()-97*60*60_000) : null, status:cancelled ? 'cancelled' : 'completed',
  }).returning();
  if (!match) throw new Error('Missing match');
  await db.insert(matchPlayers).values(people.slice(0,4).map(user => ({ matchId:match.id, userId:user.id,
    rsvp:'in' as const, isVerified:true, source:'app' as const, attendance:'present' as const, checkedInAt:match.kickoffAt })));
  return { match, host, owner, manager, member, organiser, squad };
}
