import { renderToStaticMarkup } from 'react-dom/server';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '@campus-ball/shared/mock';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/components/lineup/one-side-pitch', () => ({ OneSidePitch: () => null }));
vi.mock('@/components/lineup/formation-pitch', () => ({ FormationPitch: () => null }));
vi.mock('@/hooks/use-pitch-style', () => ({ usePitchStyle: () => ['flat', vi.fn()] }));
import { SquadNextMatch } from './squad-next-match';

let match: MatchDetail;
beforeAll(async () => {
  const api = createMockApi(createReviewFixtureState(FIXTURE_ANCHOR));
  const base = await api.getMatchBySlug('review-squad-completed');
  match = { ...base, status: 'filling', minPlayers: 10,
    counts: { ...base.counts, confirmed: 8, expectedTurnout: 7.2, comingLater: 1, guestsPending: 2 } };
});

describe.each([false, true])('turnout groups, wideHome=%s', wideHome => {
  const render = (value: MatchDetail) => renderToStaticMarkup(<SquadNextMatch match={value} viewerId={null} onPress={() => {}} wideHome={wideHome} />);

  it('renders all five items and announces every note in the shared label', () => {
    const html = render(match);
    // Wide Home's brief already has a readiness line saying how many more are needed, so its strip leaves it out.
    const notes = wideHome ? ['+1 coming later', '2 pending'] : ['+1 coming later', '2 pending', '2 more needed'];
    for (const text of ['Confirmed', '~7', 'Likely', ...notes]) expect(html).toContain(`>${text}<`);
    expect(html).toContain(`aria-label="8 confirmed, around 7 likely, ${notes.join(', ')}"`);
    expect(html.match(/>2 more needed/gi)).toHaveLength(1);
    expect(html.indexOf('turnout-numbers')).toBeLessThan(html.indexOf('turnout-notes'));
    expect(html.indexOf('>Likely<')).toBeLessThan(html.indexOf('turnout-notes'));
    expect(html).not.toContain('text-overflow:ellipsis');
  });

  it('keeps a confirmed-only strip free of empty notes and invented likely counts', () => {
    const html = render({ ...match, minPlayers: 8, counts: { ...match.counts, expectedTurnout: null, comingLater: 0, guestsPending: 0 } });
    expect(html).toContain('aria-label="8 confirmed"');
    expect(html).toContain('>Confirmed<');
    expect(html).not.toContain('turnout-notes');
    expect(html).not.toContain('>Likely<');
  });

  it('does not request more players once the match is no longer filling', () => {
    const html = render({ ...match, status: 'locked' });
    expect(html).toContain('aria-label="8 confirmed, around 7 likely, +1 coming later, 2 pending"');
    expect(html).not.toContain('2 more needed');
  });

  it('keeps a genuine zero likely count visible', () => {
    const html = render({ ...match, counts: { ...match.counts, expectedTurnout: 0 } });
    expect(html).toContain('>~0<');
    expect(html).toContain('around 0 likely');
  });
});
