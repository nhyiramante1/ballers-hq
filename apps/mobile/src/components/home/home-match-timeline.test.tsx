import { renderToStaticMarkup } from 'react-dom/server';
import { createMockApi } from '@campus-ball/shared/mock';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/components/lineup/one-side-pitch', () => ({ OneSidePitch: () => 'pitch-marker' }));
vi.mock('@/components/lineup/formation-pitch', () => ({ FormationPitch: () => 'pitch-marker' }));
vi.mock('@/hooks/use-pitch-style', () => ({ usePitchStyle: () => ['flat', vi.fn()] }));
import { HomeMatchTimeline } from './home-match-timeline';
import { SquadNextMatch } from '@/components/squad/squad-next-match';

let match: MatchDetail;
beforeAll(async () => {
  const api = createMockApi();
  const [summary] = await api.listMatches();
  match = await api.getMatch(summary.id);
});
describe('shared phone/wide Home timeline', () => {
  it.each([false, true])('contains exactly five stages in the actual formation card (wideHome %s)', wideHome => {
    const html = renderToStaticMarkup(<SquadNextMatch match={match} viewerId={null} onPress={() => {}} showTimeline wideHome={wideHome} />);
    expect(html.match(/MATCH TIMELINE/g)).toHaveLength(1);
    for (const label of ['ANSWER', 'LOCK', 'CHECK-IN', 'FULL TIME', 'RATINGS']) expect(html).toContain(`>${label}<`);
    expect(html).not.toContain('>KICKOFF<');
    if (!wideHome) expect(html.indexOf('pitch-marker')).toBeLessThan(html.indexOf('MATCH TIMELINE'));
  });
  it('keeps the phone timeline opt-in for other SquadNextMatch callers', () => {
    expect(renderToStaticMarkup(<SquadNextMatch match={match} viewerId={null} onPress={() => {}} />)).not.toContain('MATCH TIMELINE');
  });
  it('announces state and detail without relying on dot colour', () => {
    const finished: MatchDetail = { ...match, status: 'completed', ratingsRevealedAt: null, ratingReceived: { status: 'pending' }, mvpResult: { status: 'pending' }, viewer: { ...match.viewer, canRate: true, hasRatedTeammates: false } };
    const html = renderToStaticMarkup(<HomeMatchTimeline match={finished} now={new Date()} showMatch />);
    expect(html).toContain('RATINGS, current stage, Rate teammates');
    expect(html).toContain('FULL TIME, done,');
    expect(html).not.toContain('RATINGS, done');
  });
});
