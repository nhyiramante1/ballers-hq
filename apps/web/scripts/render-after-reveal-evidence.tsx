import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ImageResponse } from 'next/og';
import type { PublicMatch } from '@campus-ball/shared/contract';
import type { ResultCardData } from '../src/server/match/result-card';
import { ResultPoster, resultPosterSize } from '../src/og/ResultPoster';
import { loadResultPosterCrestSources, resultPosterAppIcon, resultPosterBoldFont } from '../src/og/result-poster-assets.server';

const output = process.env.AFTER_REVEAL_EVIDENCE_DIR;
if (!output) throw new Error('Set AFTER_REVEAL_EVIDENCE_DIR to a local evidence directory');
const match: PublicMatch = { slug: 'local-after-reveal', status: 'settled', venueName: 'Phi Chi', venueArea: 'Test', kickoffAt: '2026-10-15T23:00:00Z', timezone: 'America/New_York', minPlayers: 10, counts: { confirmed: 12, guestsPending: 0, expectedTurnout: 12, checkedIn: 12 }, guestSquadChoices: [], players: [], roles: [] };
const card: ResultCardData = { id: 'local-after-reveal', status: 'settled', home: { name: 'Jama Black Stars', crest: null }, away: null, opponentName: 'Caucasian Invasion', result: null, score: { home: 3, away: 1, pending: false }, playedCount: 12, ratingsRevealed: true, mvp: { name: 'Xanku', score: 98, dayRating: 9.8, raterCount: 4, voted: true } };
async function main() {
  await mkdir(output!, { recursive: true });
  const [crestSources, appIconSrc, font] = await Promise.all([loadResultPosterCrestSources([]), resultPosterAppIcon, resultPosterBoldFont]);
  for (const theme of ['dark', 'light'] as const) {
    const response = new ImageResponse(<ResultPoster match={match} card={card} format="feed" theme={theme} crestSources={crestSources} appIconSrc={appIconSrc} dayLabel="Thu, Oct 15" kickoffTime="7:00 PM" />, { ...resultPosterSize('feed'), fonts: [{ name: 'Inter', data: font, weight: 700, style: 'normal' }] });
    await writeFile(resolve(output!, `result-${theme}.png`), Buffer.from(await response.arrayBuffer()));
  }
}
void main();
