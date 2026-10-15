import { getDb } from '@campus-ball/db';
import { ImageResponse } from 'next/og';
import { PodiumPoster } from '@/og/PodiumPoster';
import { resultPosterBoldFont } from '@/og/result-poster-assets.server';
import { loadPodiumShirtSources } from '@/og/podium-assets.server';
import { loadPodiumCardData } from '@/server/match/podium-card';
import { resultCardCacheHeaders } from '@/server/match/result-card-version';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  const card = await loadPodiumCardData(getDb(), slug);
  if (!card) return new Response('Podium not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'no-store' } });
  const query = new URL(request.url).searchParams;
  const theme = query.get('theme') === 'light' ? 'light' : 'dark';
  const shirtSources = await loadPodiumShirtSources(card.players.map(player => player.colour));
  return new ImageResponse(<PodiumPoster card={card} theme={theme} shirtSources={shirtSources} />, {
    width: 1080, height: 1350,
    fonts: [{ name: 'Inter', data: await resultPosterBoldFont, weight: 700, style: 'normal' }],
    headers: resultCardCacheHeaders(query.get('v'), card.version),
  });
}
