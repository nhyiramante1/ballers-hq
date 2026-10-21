import { unstable_cache } from 'next/cache';
import { ImageResponse } from 'next/og';
import { TeamOfTheGamePoster } from '@/og/TeamOfTheGamePoster';
import { loadPodiumShirtSources } from '@/og/podium-assets.server';
import { resultPosterBoldFont } from '@/og/result-poster-assets.server';
import type { GameTeamCard } from './team-of-the-game-card';

export class GameTeamNotFound extends Error {}
const inFlight = new Map<string, Promise<string>>();

/** Persistent Next Data Cache plus per-instance cold-request coalescing, keyed by public content. */
export function gameTeamImage(card: GameTeamCard, theme: 'light' | 'dark'): Promise<string> {
  const key = `${card.version}:${theme}`;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const promise = unstable_cache(async () => {
    const shirtSources = await loadPodiumShirtSources(card.players.map(player => player.colour));
    const response = new ImageResponse(<TeamOfTheGamePoster card={card} theme={theme} shirtSources={shirtSources} />, {
      width: 1080, height: 1080, fonts: [{ name: 'Inter', data: await resultPosterBoldFont, weight: 700, style: 'normal' }],
    });
    return Buffer.from(await response.arrayBuffer()).toString('base64');
  }, ['game-team-image-v1', card.version, theme], { revalidate: false })().finally(() => { inFlight.delete(key); });
  inFlight.set(key, promise);
  return promise;
}
