import { SITE_URL } from '@campus-ball/shared/config';
import { routes, type MatchSummary } from '@campus-ball/shared/contract';
import { isPastScheduledEnd } from '@campus-ball/shared/match-rules';
// Moved to the shared package once the web public-match page needed the identical
// string for "Open in Ballers HQ" — see the docblock at the shared declaration.
// Re-exported so every existing import of `publicMatchUrl` from this file keeps working.
import { publicMatchUrl } from '@campus-ball/shared/linking';
export { publicMatchUrl } from '@campus-ball/shared/linking';

export type SharePayload = {
  title: string;
  message: string;
  publicUrl: string;
  cardUrl: string;
};

export type ShareAdapter = {
  shareImage?: (cardUrl: string, payload: SharePayload) => Promise<boolean>;
  shareText: (payload: SharePayload) => Promise<void>;
};

export function ogCardUrl(slug: string): string {
  return new URL(routes.ogCard(slug), SITE_URL).toString();
}

/**
 * **Sharing runs until the match is scheduled to end — owner 2026-08-25.** It used to stop at
 * kickoff by way of a status list (`filling | locked | at_risk`), so the moment a match went
 * `live` the share button vanished from a game people were still arriving at.
 *
 * **Expressed as the boundary, not as a second list.** A list would have needed `live` adding to
 * it, and would then have been a separate thing to keep in step with the lineup and check-in
 * rules that close at the same instant. `isPastScheduledEnd` is that instant, once.
 *
 * `draft` and `cancelled` are excluded on their own terms rather than by time: there is nothing
 * to share yet, and nothing to share any more.
 */
export function canShareMatch(
  match: Pick<MatchSummary, 'status' | 'kickoffAt' | 'durationMin'> & Partial<Pick<MatchSummary, 'endedAt'>>,
  now: Date = new Date(),
): boolean {
  if (match.status === 'draft' || match.status === 'cancelled') return false;
  // A host's full time ends sharing too, not only the scheduled end.
  const endedAt = match.endedAt ? new Date(match.endedAt) : null;
  return !isPastScheduledEnd(now, new Date(match.kickoffAt), match.durationMin, endedAt);
}

export function shareStatusCopy(match: Pick<MatchSummary, 'status' | 'venue' | 'minPlayers' | 'counts'>): string {
  const needed = Math.max(0, match.minPlayers - match.counts.confirmed);
  if (match.status === 'locked') return `MATCH IS ON at ${match.venue.name}.`;
  if (match.status === 'at_risk') return `${match.venue.name} is AT RISK — ${needed} ${needed === 1 ? 'player' : 'players'} needed right now.`;
  return `${match.venue.name}: ${needed} more needed to lock.`;
}

export function buildSharePayload(match: MatchSummary): SharePayload {
  const publicUrl = publicMatchUrl(match.slug);
  const cardUrl = new URL(ogCardUrl(match.slug));
  if (match.latestVenueChange) cardUrl.searchParams.set('location', `${match.venue.id}-${Date.parse(match.latestVenueChange.changedAt)}`);
  return {
    title: `${match.venue.name} match`,
    message: `${shareStatusCopy(match)}\n${publicUrl}`,
    publicUrl,
    cardUrl: cardUrl.toString(),
  };
}

export async function executeShare(match: MatchSummary, adapter: ShareAdapter): Promise<'image' | 'text'> {
  const payload = buildSharePayload(match);
  if (adapter.shareImage && await adapter.shareImage(payload.cardUrl, payload)) return 'image';
  await adapter.shareText(payload);
  return 'text';
}
