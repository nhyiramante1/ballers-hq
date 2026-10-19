import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ImageResponse } from 'next/og';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import nextConfig from '../../next.config';
import type { PublicMatch } from '@campus-ball/shared/contract';
import type { ResultCardData, ResultCardSquad } from '@/server/match/result-card';
import { ResultPoster, resultPosterSize } from './ResultPoster';
import { loadResultPosterCrestSources, resultPosterBoldFont } from './result-poster-assets.server';
import { loadPodiumShirtSources } from './podium-assets.server';
const squad: ResultCardSquad = { name: 'Jama Boys', crest: { id: 'lion', primary: 'crimson', secondary: 'gold' } };
const match: PublicMatch = { slug: 'redesign-fixture', status: 'completed', venueName: 'Phi Chi Field', venueArea: 'Local fixture', kickoffAt: '2026-10-18T21:00:00Z', timezone: 'America/New_York', minPlayers: 10, counts: { confirmed: 18, expectedTurnout: 18, checkedIn: 18, guestsPending: 0 }, players: [], roles: [], guestSquadChoices: [] };
describe('real result-card redesign poster matrix', () => {
  it.each(['black','white','green','blue','red','yellow'])('uses byte-identical in-app %s shirt artwork', colour => {
    expect(readFileSync(join(process.cwd(),'apps/web/assets/result-card/jersey',`${colour}.webp`)))
      .toEqual(readFileSync(join(process.cwd(),'apps/mobile/assets/images/jersey',`${colour}.webp`)));
    expect(nextConfig.outputFileTracingIncludes?.['/api/og/match/*']).toContain('./assets/result-card/jersey/*.webp');
  });
  it.each(['kit','pending','squad'] as const)('renders %s with real assets in both themes', async kind => {
    const kit = kind !== 'squad';
    const card: ResultCardData & { squad: ResultCardSquad } = { id: 'redesign-fixture', title: 'Jama Boys vs Black Stars', status: 'completed', squad,
      home: kit ? { name: 'Black', crest: null, kit: 'black' } : squad,
      away: kit ? { name: 'White', crest: null, kit: 'white' } : { name: 'Black Stars', crest: { id: 'eagle', primary: 'royal', secondary: 'white' } },
      opponentName: null, result: null, score: { home: 9, away: 9, pending: kind==='pending' }, playedCount: 18, ratingsRevealed: false, mvp: null };
    const sources = await loadResultPosterCrestSources([squad.crest,card.home.crest,card.away?.crest]);
    const shirts = await loadPodiumShirtSources(['black','white']);
    for(const theme of ['light','dark'] as const) {
      const element = <ResultPoster match={match} card={card} format="feed" theme={theme} crestSources={sources} shirtSources={shirts} dayLabel="Sun, Oct 18" kickoffTime="5:00 PM" />;
      const html=renderToStaticMarkup(element);
      if(process.env.RESULT_REDESIGN_PHASE!=='before') { expect(html).toContain('Jama Boys');expect(html).toContain('Jama Boys vs Black Stars');if(kit)expect(html).toContain('Kit shirt'); }
      const image=new ImageResponse(element,{...resultPosterSize('feed'),fonts:[{name:'Inter',data:await resultPosterBoldFont,weight:700,style:'normal'}]});
      const bytes=Buffer.from(await image.arrayBuffer());expect(bytes.readUInt32BE(16)).toBe(1080);
      if(process.env.RESULT_REDESIGN_EVIDENCE_DIR){await mkdir(process.env.RESULT_REDESIGN_EVIDENCE_DIR,{recursive:true});await writeFile(join(process.env.RESULT_REDESIGN_EVIDENCE_DIR,`poster-${process.env.RESULT_REDESIGN_PHASE??'after'}-${kind}-${theme}.png`),bytes);}
    }
  },20000);
});
