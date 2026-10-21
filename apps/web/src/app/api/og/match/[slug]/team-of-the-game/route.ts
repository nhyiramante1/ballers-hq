import { getDb } from '@campus-ball/db';
import { loadGameTeamCard } from '@/server/match/team-of-the-game-card';
import { gameTeamImage, GameTeamNotFound } from '@/server/match/team-of-the-game-image';

export const runtime = 'nodejs';
const noStore = { 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'no-store' };

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  const url = new URL(request.url);
  const theme = url.searchParams.get('theme') === 'light' ? 'light' : 'dark';
  const version = url.searchParams.get('v');
  try {
    const card = await loadGameTeamCard(getDb(), slug);
    if (!card) throw new GameTeamNotFound();
    if (!version) {
      url.search = new URLSearchParams({ theme, v: card.version }).toString();
      return new Response(null, { status: 307, headers: { ...noStore, Location: url.toString() } });
    }
    if (version !== card.version) throw new GameTeamNotFound();
    const etag = `"${version}-${theme}"`;
    const headers = { 'Cache-Control': 'public, max-age=0, must-revalidate', 'CDN-Cache-Control': 'public, s-maxage=3600',
      'Vercel-CDN-Cache-Control': 'public, s-maxage=3600', ETag: etag };
    if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
    const encoded = await gameTeamImage(card, theme);
    return new Response(Buffer.from(encoded, 'base64'), { headers: { 'Content-Type': 'image/png', ...headers } });
  } catch (error) {
    if (error instanceof GameTeamNotFound) return new Response('Team of the Game not found', { status: 404, headers: noStore });
    throw error;
  }
}
