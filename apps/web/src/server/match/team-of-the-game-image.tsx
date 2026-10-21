import { unstable_cache } from 'next/cache';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { TeamOfTheGamePoster, gameTeamPosterSize } from '@/og/TeamOfTheGamePoster';
import { loadGameTeamTurfSource, loadGameTeamFonts } from '@/og/team-of-the-game-assets.server';
import { loadPodiumShirtSources } from '@/og/podium-assets.server';
import type { GameTeamCard } from './team-of-the-game-card';

export class GameTeamNotFound extends Error {}
const inFlight = new Map<string, Promise<string>>();

/** Cold-render path, also exercised directly for visual proofs and timings. No database work. */
export async function renderGameTeamImage(card: GameTeamCard, theme: 'light' | 'dark'): Promise<Buffer> {
  const [shirtSources, turfSource, fonts] = await Promise.all([
    loadPodiumShirtSources(card.players.map(player => player.colour)), loadGameTeamTurfSource(theme), loadGameTeamFonts(),
  ]);
  const { width, height } = gameTeamPosterSize();
  // Build the pure tree first so Satori can preload the nested SVG turf image before serializing it.
  const response = new ImageResponse(TeamOfTheGamePoster({ card, theme, shirtSources, turfSource }), {
    width, height, fonts,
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
  }, ['game-team-image-v3', card.version, theme], { revalidate: false })().finally(() => { inFlight.delete(key); });
  inFlight.set(key, promise);
  return promise;
}
