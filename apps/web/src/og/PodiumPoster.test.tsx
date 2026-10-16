import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { ImageResponse } from 'next/og';
import { describe, expect, it } from 'vitest';
import { floodlit } from '@campus-ball/shared/theme';
import { TEAM_COLOUR } from '@campus-ball/shared/contract';
import { PodiumPoster, PODIUM_OPTION_A } from './PodiumPoster';
import { loadPodiumShirtSources } from './podium-assets.server';
import { resultPosterBoldFont } from './result-poster-assets.server';
import type { PodiumCardData } from '@/server/match/podium-card';
import nextConfig from '../../next.config';

// Exact fictional preview values from Third's reviewed Option A, not production rows.
const card: PodiumCardData = {
  version: 'visual-fixture', title: 'EZ DUB', matchup: 'Jama Black Stars v Caucasian Invasion',
  kickoffAt: '2026-10-15T17:00:00.000Z', timezone: 'America/New_York', venue: 'Phi Chi',
  score: { home: 3, away: 1, pending: false }, source: 'MVP vote',
  players: [
    { id: 'marcus', rank: 1, name: 'Marcus Hale', number: 10, colour: 'black', dayRating: 8.6, currentRating: 73, source: 'MVP vote' },
    { id: 'theo', rank: 2, name: 'Theo Brandt', number: 8, colour: 'black', dayRating: 8.1, currentRating: 70, source: 'Top rated' },
    { id: 'riley', rank: 3, name: 'Riley Chen', number: 11, colour: 'black', dayRating: 7.8, currentRating: 68, source: 'Top rated' },
  ],
};

describe('reviewed Option A server render parity', () => {
  it('bundles byte-identical app shirt artwork for every kit, not substitute SVGs', () => {
    expect(nextConfig.outputFileTracingIncludes?.['/api/og/match/*/podium']).toContain('./assets/result-card/jersey/*.webp');
    for (const colour of TEAM_COLOUR) {
      expect(readFileSync(join(process.cwd(), 'apps/web/assets/result-card/jersey', `${colour}.webp`)))
        .toEqual(readFileSync(join(process.cwd(), 'apps/mobile/assets/images/jersey', `${colour}.webp`)));
    }
  });
  it('retains the approved tier and shirt sizes, shared colours, score placement and captions', async () => {
    expect(PODIUM_OPTION_A).toEqual({ scale: 2, panelWidth: 500, shirtScale: 2.4, winnerHeight: 212, secondHeight: 190, thirdHeight: 168 });
    const sources = await loadPodiumShirtSources(['black']);
    expect(sources.black).toMatch(/^data:image\/png;base64,/);
    const html = renderToStaticMarkup(<PodiumPoster card={card} theme="dark" shirtSources={sources} />);
    for (const colour of [floodlit.dark.background, floodlit.dark.panel, floodlit.dark.panelRaised, floodlit.dark.primary, floodlit.dark.border]) expect(html).toContain(colour);
    expect(html.match(/<img/g)).toHaveLength(3);
    expect(html).not.toContain('<svg');
    expect(html).toContain('Jama Black Stars 3–1 Caucasian Invasion');
    expect(html).toContain('ON THE DAY · CURRENT OVERALL');
    expect(html.match(/TOP RATED/g)).toHaveLength(2);
    expect(html).toContain('MVP VOTE');
    expect(html).toContain('Current 73');
    expect(html).toContain('>86<');
    expect(html).not.toContain('/ 10');
    expect(html).toContain('THEO');
    expect(html).toContain('MARCUS');
    expect(html.indexOf('Theo Brandt')).toBeLessThan(html.indexOf('Marcus Hale'));
    expect(html.indexOf('Marcus Hale')).toBeLessThan(html.indexOf('Riley Chen'));
  });
  it('prints the full multiword nickname on the shirt and shrinks longer text instead of truncating', async () => {
    const sources = await loadPodiumShirtSources(['black']);
    const fullName = 'THE BIG MULTI WORD NICKNAME';
    const renamed = { ...card, players: [{ ...card.players[0]!, name: 'BIG KOK', nickname: 'BIG KOK' }, { ...card.players[1]!, nickname: fullName }, card.players[2]!] };
    const html = renderToStaticMarkup(<PodiumPoster card={renamed} theme="dark" shirtSources={sources} />);
    expect(html.match(/BIG KOK/g)).toHaveLength(2);
    expect(html).toContain(fullName);
    expect(html).not.toContain('BIG…');
    const response = new ImageResponse(<PodiumPoster card={renamed} theme="dark" shirtSources={sources} />, { width: 1080, height: 1350, fonts: [{ name: 'Inter', data: await resultPosterBoldFont, weight: 700, style: 'normal' }] });
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.readUInt32BE(16)).toBe(1080);
    if (process.env.PODIUM_EVIDENCE_DIR) {
      await mkdir(process.env.PODIUM_EVIDENCE_DIR, { recursive: true });
      await writeFile(join(process.env.PODIUM_EVIDENCE_DIR, 'nickname-full.png'), bytes);
    }
  });
  it('renders same-input reference PNGs for owner comparison in both themes', async () => {
    const sources = await loadPodiumShirtSources(['black']);
    for (const theme of ['dark', 'light'] as const) {
      const response = new ImageResponse(<PodiumPoster card={card} theme={theme} shirtSources={sources} />, {
        width: 1080, height: 1350, fonts: [{ name: 'Inter', data: await resultPosterBoldFont, weight: 700, style: 'normal' }],
      });
      const bytes = Buffer.from(await response.arrayBuffer());
      expect(bytes.readUInt32BE(16)).toBe(1080);
      expect(bytes.readUInt32BE(20)).toBe(1350);
      if (process.env.PODIUM_EVIDENCE_DIR) {
        await mkdir(process.env.PODIUM_EVIDENCE_DIR, { recursive: true });
        await writeFile(join(process.env.PODIUM_EVIDENCE_DIR, `approved-option-a-${theme}.png`), bytes);
      }
    }
  }, 30000);
});
