import { unstable_cache } from 'next/cache';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { TeamOfTheGamePoster, gameTeamPosterSize } from '@/og/TeamOfTheGamePoster';
import { loadGameTeamTurfSource } from '@/og/team-of-the-game-assets.server';
import { loadPodiumShirtSources } from '@/og/podium-assets.server';
import { resultPosterBoldFont } from '@/og/result-poster-assets.server';
import type { GameTeamCard } from './team-of-the-game-card';

export class GameTeamNotFound extends Error {}
const inFlight = new Map<string, Promise<string>>();

/** Cold-render path, also exercised directly for visual proofs and timings. No database work. */
export async function renderGameTeamImage(card: GameTeamCard, theme: 'light' | 'dark'): Promise<Buffer> {
  const [shirtSources, turfSource, font] = await Promise.all([
    loadPodiumShirtSources(card.players.map(player => player.colour)), loadGameTeamTurfSource(theme), resultPosterBoldFont,
  ]);
  const { width, height } = gameTeamPosterSize(card.half);
  const response = new ImageResponse(<TeamOfTheGamePoster card={card} theme={theme} shirtSources={shirtSources} turfSource={turfSource} />, {
    width, height, fonts: [{ name: 'Inter', data: font, weight: 700, style: 'normal' }],
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  // Detailed light turf can exceed Next's 2 MiB entry limit after base64 encoding.
  // Quantize only large final PNGs, never upscale or change the source artwork.
  return bytes.length > 1_200_000 ? sharp(bytes).png({ palette: true, colours: 256, dither: 0.5 }).toBuffer() : bytes;
}

/** Persistent Next Data Cache plus per-instance cold-request coalescing, keyed by public content. */
export function gameTeamImage(card: GameTeamCard, theme: 'light' | 'dark'): Promise<string> {
  const key = `${card.version}:${theme}`;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const promise = unstable_cache(async () => {
    return (await renderGameTeamImage(card, theme)).toString('base64');
  }, ['game-team-image-v2', card.version, theme], { revalidate: false })().finally(() => { inFlight.delete(key); });
  inFlight.set(key, promise);
  return promise;
}
