import { SITE_URL } from '@campus-ball/shared/config';
import { routes, type MatchSummary } from '@campus-ball/shared/contract';
// Moved to the shared package once the web public-match page needed the identical
// string for "Open in Calvin Ballers" — see the docblock at the shared declaration.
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

export function canShareMatch(status: MatchSummary['status']): boolean {
  return status === 'filling' || status === 'locked' || status === 'at_risk';
}

export function shareStatusCopy(match: Pick<MatchSummary, 'status' | 'venue' | 'minPlayers' | 'counts'>): string {
  const needed = Math.max(0, match.minPlayers - match.counts.confirmed);
  if (match.status === 'locked') return `MATCH IS ON at ${match.venue.name}.`;
  if (match.status === 'at_risk') return `${match.venue.name} is AT RISK — ${needed} ${needed === 1 ? 'player' : 'players'} needed right now.`;
  return `${match.venue.name}: ${needed} more needed to lock.`;
}

export function buildSharePayload(match: MatchSummary): SharePayload {
  const publicUrl = publicMatchUrl(match.slug);
  return {
    title: `${match.venue.name} match`,
    message: `${shareStatusCopy(match)}\n${publicUrl}`,
    publicUrl,
    cardUrl: ogCardUrl(match.slug),
  };
}

export async function executeShare(match: MatchSummary, adapter: ShareAdapter): Promise<'image' | 'text'> {
  const payload = buildSharePayload(match);
  if (adapter.shareImage && await adapter.shareImage(payload.cardUrl, payload)) return 'image';
  await adapter.shareText(payload);
  return 'text';
}
