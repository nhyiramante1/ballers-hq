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
import { MatchLockProgress } from '@/components/match/match-lock-progress';
import { turnoutNotes } from '@/view-models/turnout-copy';

let match: MatchDetail;
beforeAll(async () => {
  const api = createMockApi(createReviewFixtureState(FIXTURE_ANCHOR));
  const base = await api.getMatchBySlug('review-squad-completed');
  match = { ...base, status: 'filling', lockedAt: null, awaySquad: null, squadMatchSettings: null, minPlayers: 10,
    counts: { ...base.counts, confirmed: 8, expectedTurnout: 7.2, comingLater: 1, guestsPending: 2 } };
});

const notes = 'About 7 expected, from show rates · 1 more coming late · 2 guests awaiting approval';

describe.each([false, true])('clear turnout count, wideHome=%s', wideHome => {
  const render = (value: MatchDetail) => renderToStaticMarkup(<SquadNextMatch match={value} viewerId={null} onPress={() => {}} wideHome={wideHome} />);

  it('shows one headcount with explanatory sentences, matching its accessible label', () => {
    const html = render(match);
    expect(html).toContain(`aria-label="8 of 10 confirmed. ${wideHome ? '' : '2 more to lock. '}${notes}"`);
    expect(html).toContain('>8<');
    expect(html).toContain('>of 10 confirmed<');
    expect(html).toContain(`>${notes}<`);
    expect(html).toContain('data-testid="turnout-progress"');
    expect(html).toContain('width:80%');
    // Wide Home keeps the lock target on its readiness line, never twice in the strip.
    expect(html.match(/>2 more to lock/g)).toHaveLength(1);
    expect(html.includes('data-testid="turnout-lock-copy"')).toBe(!wideHome);
    expect(html.match(/data-testid="turnout-count"/g)).toHaveLength(1);
    expect(html).not.toContain('~7');
    expect(html).not.toContain('>Later<');
    expect(html).not.toContain('text-overflow:ellipsis');
  });

  it('keeps a confirmed-only strip free of empty notes and invented likely counts', () => {
    const html = render({ ...match, minPlayers: 8, counts: { ...match.counts, expectedTurnout: null, comingLater: 0, guestsPending: 0 } });
    expect(html).toContain('aria-label="8 confirmed"');
    expect(html).toContain('>confirmed<');
    expect(html).not.toContain('turnout-notes');
    expect(html).not.toContain('turnout-progress');
    expect(html).not.toContain('expected, from show rates');
  });

  it('does not request more players once the match is no longer filling', () => {
    const html = render({ ...match, status: 'locked' });
    expect(html).toContain(`aria-label="8 confirmed. ${notes}"`);
    expect(html).not.toContain('more to lock');
    expect(html).not.toContain('of 10 confirmed');
    expect(html).not.toContain('turnout-progress');
  });

  it('keeps a genuine zero likely count visible', () => {
    const html = render({ ...match, counts: { ...match.counts, expectedTurnout: 0 } });
    expect(html).toContain('About 0 expected, from show rates');
  });

  it('uses singular guest wording and explains that late arrivals are additional', () => {
    const html = render({ ...match, counts: { ...match.counts, guestsPending: 1 } });
    expect(html).toContain('1 more coming late · 1 guest awaiting approval');
    expect(html).not.toContain('1 guests');
  });

  it('drops the threshold and progress bar once enough players are confirmed', () => {
    const html = render({ ...match, counts: { ...match.counts, confirmed: 12 } });
    expect(html).toContain(`aria-label="12 confirmed. ${notes}"`);
    expect(html).not.toContain('more to lock');
    expect(html).not.toContain('turnout-progress');
  });
});

it('shares the plain-language notes and lock wording with the existing match lock card', () => {
  const html = renderToStaticMarkup(<MatchLockProgress match={match} />);
  expect(html).toContain(`>${notes}<`);
  expect(html).toContain(`aria-label="8 of 10 confirmed. 2 more to lock. ${notes}"`);
});

it('omits absent estimates and zero notes, and pluralizes additional late arrivals', () => {
  expect(turnoutNotes({ ...match.counts, expectedTurnout: null, comingLater: undefined, guestsPending: 0 })).toBe('');
  expect(turnoutNotes({ ...match.counts, expectedTurnout: null, comingLater: 3, guestsPending: 1 })).toBe('3 more coming late · 1 guest awaiting approval');
});
