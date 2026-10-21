import { and, asc, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import { matches, matchPlayers, squadMembers, squads, profiles, type Db } from '@campus-ball/db';
import { visibleToViewer, loadDetail, summary } from './service';
import { visibleInHistory } from './history-visibility';
import { excludeDemoMatches } from '../demo-match/config';
import { loadVenueHistories } from './venue-history';

/** Original 201dc17a list implementation, retained only as the test/measurement oracle. */
export async function legacyMatchList(db: Db, userId: string, supportsTwoSidedResultDisputes = false, supportsAppMode = false, supportsSocialPlatform = true) {
  const [account] = supportsAppMode ? await db.select({
    appMode: profiles.appMode
  }).from(profiles).where(eq(profiles.userId, userId)).limit(1) : [{
    appMode: "playing" as const
  }];
  const modeFilter = !supportsAppMode ? undefined : account?.appMode === "organizing" ? eq(matches.organizerUserId, userId) : or(isNull(matches.organizerUserId), ne(matches.organizerUserId, userId), inArray(matches.id, db.select({
    matchId: matchPlayers.matchId
  }).from(matchPlayers).where(eq(matchPlayers.userId, userId))));
  const rows = await db
  // `status` joins the projection for #279 fix 2: it decides which single row gets a
  // share-card stamp. The cached column, not a derived status — `list` already filters on
  // it one line down, and the cost of it being stale here is one card cached for 60
  // seconds instead of a year, never a wrong card.
  .select({
    id: matches.id,
    hostId: matches.hostId,
    status: matches.status
  }).from(matches).innerJoin(squads, eq(squads.id, matches.squadId)).where(and(ne(matches.status, "draft"), visibleInHistory(db), isNull(squads.suspendedAt), visibleToViewer(db, userId), modeFilter)).orderBy(asc(matches.kickoffAt));
  const hostedDrafts = await db.select({
    id: matches.id
  }).from(matches).innerJoin(squads, eq(squads.id, matches.squadId)).where(and(eq(matches.status, "draft"), visibleInHistory(db), isNull(squads.suspendedAt), modeFilter, or(eq(matches.hostId, userId), eq(matches.organizerOfferUserId, userId), inArray(matches.squadId, db.select({
    squadId: squadMembers.squadId
  }).from(squadMembers).where(and(eq(squadMembers.userId, userId), inArray(squadMembers.role, ["owner", "manager"])))), inArray(matches.awaySquadId, db.select({
    squadId: squadMembers.squadId
  }).from(squadMembers).where(and(eq(squadMembers.userId, userId), inArray(squadMembers.role, ["owner", "manager"]))))))).orderBy(asc(matches.kickoffAt));
  const visibleRows = excludeDemoMatches(rows);
  /**
   * **#279 fix 2. One card stamp per list, not one per match.**
   *
   * Home draws exactly one played-result card — the latest — and that is the only summary
   * whose `resultCardVersion` is read. Every other finished match in the list was paying ~16
   * queries to produce a hash nothing asked for, and `rows` is ordered by kickoff, so the
   * last finished row is the one Home will show.
   *
   * **Kept rather than dropped entirely** because the stamp is what makes the OG image
   * cacheable as `immutable`; without it the banner's poster falls back to a 60-second cache
   * and is re-rendered far more often. Keeping it for the one card that is actually displayed
   * preserves that and discards the rest.
   */
  const stamped = [...visibleRows].reverse().find(row => row.status === "completed" || row.status === "settled")?.id ?? null;
  const venueHistories = await loadVenueHistories(db, [...hostedDrafts, ...visibleRows].map(row => row.id));
  return Promise.all([...hostedDrafts, ...visibleRows].map(async row => summary(await loadDetail(db, row.id, userId, {
    allowUnavailableAwaySquad: true,
    supportsTwoSidedResultDisputes,
    supportsSocialPlatform,
    skipCardVersions: row.id !== stamped,
    venueHistory: venueHistories.get(row.id) ?? []
  }))));
}
