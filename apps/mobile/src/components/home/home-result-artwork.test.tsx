import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '@campus-ball/shared/mock';
vi.mock('react-native', async original => ({ ...await original<typeof import('react-native')>(), Image: ({accessibilityLabel}:{accessibilityLabel:string}) => <img alt={accessibilityLabel} /> }));
vi.mock('@/components/squad/squad-crest', () => ({ SquadCrestMark: () => null }));
vi.mock('@/components/ui/match-card', () => ({ kickoffLabel: () => 'Sun, Oct 18' }));
import { HomeResultArtwork } from './home-result-artwork';
const api = createMockApi(createReviewFixtureState(FIXTURE_ANCHOR));
it('keeps a disputed score off the artwork, while showing an undisputed pending score with its tag', async () => {
  const match = await api.getMatchBySlug('review-squad-completed');
  const base = { ...match, opponentName: 'Visitors', result: { ...match.result!, outcome: 'home_win' as const, homeScore: 3, awayScore: 1 } };
  const disputed = renderToStaticMarkup(<HomeResultArtwork match={{ ...base, result: { ...base.result, status: 'disputed' } }} />);
  expect(disputed).not.toContain('3:1');
  expect(disputed).toContain('FULL TIME');
  const pending = renderToStaticMarkup(<HomeResultArtwork match={{ ...base, result: { ...base.result, status: 'pending' } }} />);
  expect(pending).toContain('3:1');
  expect(pending).toContain('PENDING');
});
describe('single-squad identity', () => {
  it('keeps the score on a scored summary that carries no lineup', async () => {
    const { lineup: _lineup, ...match } = await api.getMatchBySlug('review-squad-completed');
    const result = { ...match.result!, status: 'final' as const, outcome: 'draw' as const, forfeitedSide: null, homeScore: 2, awayScore: 2 };
    const html = renderToStaticMarkup(<HomeResultArtwork match={{ ...match, awaySquad: null, opponentName: null, title: 'Sunday ball', result }} />);
    expect(html).toContain('2:2');
    expect(html).toContain('FULL TIME');
    expect(html).not.toContain('kit shirt');
  });
  it('renders a summary safely before lineup detail arrives, without inventing kit colours', async () => {
    const match = await api.getMatchBySlug('review-squad-completed');
    const html = renderToStaticMarkup(<HomeResultArtwork match={{ ...match, lineup: undefined, awaySquad: null, opponentName: null }} />);
    expect(html).toContain(match.squad.name);
    expect(html).toContain('home-result-artwork');
    expect(html).not.toContain('kit shirt');
  });
  it.each(['kit','pending','no-score','squad','off-app'] as const)('retains owning squad identity and facts for %s', async kind => {
    const match=await api.getMatchBySlug('review-squad-completed');
    const html=renderToStaticMarkup(<HomeResultArtwork match={{...match,title:'Jama Boys vs Black Stars',squad:{...match.squad,name:'Jama Boys'},
      venue:{...match.venue,name:'Phi Chi Field'},awaySquad:kind==='squad'?{...match.squad,name:'Black Stars'}:null,opponentName:kind==='off-app'?'Visitors United':null,
      result:kind==='no-score'?null:{...match.result!,status:kind==='pending'?'pending':'final',outcome:'draw',homeScore:9,awayScore:9},lineup:{...match.lineup,teamColours:{a:'black',b:'white'}}}} />);
    expect(html).toContain('data-testid="home-result-squad"');expect(html).toContain('Jama Boys');expect(html).toContain('Phi Chi Field');
    expect(html.includes('9:9')).toBe(kind!=='no-score');expect(html.includes('PENDING')).toBe(kind==='pending');
    expect((html.match(/kit shirt/g)??[]).length).toBe(kind==='kit'||kind==='pending'?2:0);
    expect(html).toContain('home-result-title'); // Computed centring is checked in the browser matrix.
  });
  it('uses a full-width single-line long title for crest and scored kit layouts', async () => {
    const match = await api.getMatchBySlug('review-squad-completed');
    for (const score of [null, { ...match.result!, status: 'final' as const, outcome: 'draw' as const, forfeitedSide: null, homeScore: 9, awayScore: 9 }]) {
      const html = renderToStaticMarkup(<HomeResultArtwork match={{ ...match, title: 'Jama Boys vs Black Stars', awaySquad: null, opponentName: null,
        lineup: { ...match.lineup, teamColours: { a: 'black', b: 'white' } }, result: score }} />);
      expect(html).toContain('data-testid="home-result-title"'); expect(html).toContain('Jama Boys vs Black Stars');
      expect(html.match(/Jama Boys vs Black Stars/g)).toHaveLength(1);
      if (score) { expect(html).toContain('Black'); expect(html).toContain('White'); expect(html).toContain('9:9'); }
    }
  });
  it.each(['final', 'pending', 'disputed', 'none'] as const)('shows one title and only an eligible numeric %s score', async status => {
    const match = await api.getMatchBySlug('review-squad-completed');
    const result = status === 'none' ? null : { ...match.result!, status, outcome: 'home_win' as const, homeScore: 3, awayScore: 1 };
    const html = renderToStaticMarkup(<HomeResultArtwork match={{ ...match, awaySquad: null, opponentName: null, title: 'Sunday ball', result }} />);
    expect(html.match(/Sunday ball/g)).toHaveLength(1);
    expect(html.includes('3:1')).toBe(status === 'final' || status === 'pending');
    expect(html.includes('PENDING')).toBe(status === 'pending');
    expect(html).not.toContain('Your game counts');
    expect(html).not.toContain('Full time.');
  });
  it('uses the title, then falls back to the squad name without inventing an opponent', async () => {
    const match = await api.getMatchBySlug('review-squad-completed');
    for (const title of ['EZ DUB', null]) {
      const html = renderToStaticMarkup(<HomeResultArtwork match={{ ...match, awaySquad: null, opponentName: null, result: null, title }} />);
      expect(html).toContain(title || match.squad.name);
      expect(html.split(title || match.squad.name)).toHaveLength(2);
      expect(html).toContain('FULL TIME');
      expect(html).not.toContain('SQUAD GAME');
      expect(html).not.toContain('SQUAD V SQUAD');
    }
  });
});
