import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Children, isValidElement, type ReactNode } from 'react';
import { ImageResponse } from 'next/og';
import { describe, expect, it } from 'vitest';
import { PodiumPoster } from './PodiumPoster';
import { ResultPoster, resultPosterSize } from './ResultPoster';
import { loadPodiumShirtSources } from './podium-assets.server';
import { resultPosterBoldFont, resultPosterAppIcon } from './result-poster-assets.server';
import type { PodiumCardData } from '@/server/match/podium-card';
import type { ResultCardData } from '@/server/match/result-card';
import type { PublicMatch } from '@campus-ball/shared/contract';
import { TEAM_COLOUR } from '@campus-ball/shared/contract';

const longName = 'Christopher Alexander Montgomery';
const podium: PodiumCardData = {
  matchId: 'wrapped-podium-review',
  version: 'review', title: 'Thursday evening football with the Riverside first team',
  matchup: 'Riverside Athletic Football Club v Northgate Athletic First Team',
  kickoffAt: '2026-10-15T17:00:00Z', timezone: 'UTC', venue: 'Riverside Training Ground North Pitch',
  score: { home: 3, away: 1, pending: false }, source: 'MVP vote',
  players: [1, 2, 3].map(rank => ({ id: String(rank), rank, name: longName, colour: 'black', number: 10,
    dayRating: 8.6, currentRating: 73, source: rank === 1 ? 'MVP vote' : 'Top rated' })),
};
const match: PublicMatch = { slug: 'review', status: 'settled', venueName: 'Riverside Training Ground North Pitch', venueArea: 'Test', kickoffAt: '2026-10-15T17:00:00Z', timezone: 'UTC', minPlayers: 10,
  counts: { confirmed: 12, guestsPending: 0, expectedTurnout: 12, checkedIn: 12 }, players: [], roles: [], guestSquadChoices: [] };
const result: ResultCardData = { id: 'review', status: 'settled', home: { name: 'Riverside Athletic Football Club', crest: null }, away: { name: 'Northgate Athletic First Team', crest: null }, opponentName: null, result: null,
  score: { home: 3, away: 1, pending: false }, playedCount: 12, ratingsRevealed: true,
  mvp: { name: longName, score: 98, dayRating: 9.8, raterCount: 3, voted: true } };

describe('reviewer wrapped poster witnesses', () => {
  // PNG dimensions alone do not prove content fit. The opt-in witnesses are visually
  // inspected; the separate structure assertion guards the finite text/space budget.
  it.each(['dark', 'light'] as const)('renders wrapped title/headline witnesses (%s)', async theme => {
    const sources = await loadPodiumShirtSources(TEAM_COLOUR);
    const font = await resultPosterBoldFont;
    for (const [name, element, size] of [
      ['podium-wrap', <PodiumPoster card={podium} theme={theme} shirtSources={sources} />, { width: 1080, height: 1040 }],
      ['podium-max-wrap', <PodiumPoster card={{ ...podium, title: 'W'.repeat(54), matchup: 'Wednesday Westwood Worldwide Wanderers v Westwood Wanderers Women' }} theme={theme} shirtSources={sources} />, { width: 1080, height: 1040 }],
      ['result-wrap', <ResultPoster card={result} match={match} theme={theme} format="feed" dayLabel="Thu, Oct 15" kickoffTime="7:00 PM" appIconSrc={await resultPosterAppIcon} />, resultPosterSize('feed')],
      ['result-wrap-story', <ResultPoster card={result} match={match} theme={theme} format="story" dayLabel="Thu, Oct 15" kickoffTime="7:00 PM" appIconSrc={await resultPosterAppIcon} />, resultPosterSize('story')],
    ] as const) {
      const response = new ImageResponse(element, { ...size, fonts: [{ name: 'Inter', data: font, weight: 700, style: 'normal' }] });
      const bytes = Buffer.from(await response.arrayBuffer());
      expect(bytes.readUInt32BE(16)).toBe(size.width);
      expect(bytes.readUInt32BE(20)).toBe(size.height);
      if (process.env.POSTER_REVIEW_DIR) {
        await mkdir(process.env.POSTER_REVIEW_DIR, { recursive: true });
        await writeFile(join(process.env.POSTER_REVIEW_DIR, `${name}-${theme}.png`), bytes);
      }
    }
  }, 30000);
  it('reserves report space and bounds text independently of the PNG dimensions', () => {
    const tree = ResultPoster({ card: result, match, theme: 'dark', format: 'feed', dayLabel: 'Thu, Oct 15', kickoffTime: '7:00 PM' });
    const nodes: { style?: Record<string, unknown>; children?: ReactNode }[] = [];
    const visit = (node: ReactNode) => { Children.forEach(node, child => {
      if (!isValidElement(child)) return;
      const props = child.props as { style?: Record<string, unknown>; children?: ReactNode };
      nodes.push(props);
      visit(props.children);
    }); };
    visit(tree);
    expect(nodes.some(node => node.style?.height === 550)).toBe(true);
    expect(nodes.find(node => node.children === longName)?.style).toMatchObject({ lineClamp: 2 });
    expect(nodes.filter(node => node.style?.lineClamp === 2)).toHaveLength(2);
    expect(nodes.filter(node => node.style?.flexShrink === 0).length).toBeGreaterThanOrEqual(4);
    nodes.length = 0;
    visit(PodiumPoster({ card: podium, theme: 'dark', shirtSources: {} }));
    expect(nodes.find(node => node.style?.fontSize === 32)?.style).toMatchObject({ display: 'block', lineClamp: 2, wordBreak: 'break-word' });
    expect(nodes.filter(node => node.style?.lineClamp === 2)).toHaveLength(2);
    expect(nodes.filter(node => node.style?.lineClamp === 1)).toHaveLength(1);
  });
});
