import { describe, expect, it } from 'vitest';
import { HEADLINE_TEMPLATES, HEADLINE_MAX_LENGTH, selectResultCardHeadline, type HeadlineFacts } from './result-card-headlines';
const base: HeadlineFacts = { matchId: 'a', homeName: 'Black', awayName: 'White', venueName: 'Phi Chi Field', title: 'Jama Boys vs Black Stars', result: null, score: null, attendance: 18, mvp: null, ratingsRevealed: false };
const scored = (home: number, away: number): HeadlineFacts => ({ ...base, score: { home, away, pending: false } });
const all = (facts: HeadlineFacts) => Array.from({ length: 200 }, (_, i) => selectResultCardHeadline({ ...facts, matchId: String(i), ordinal: i % 2 }));
describe('46 factual stage-aware headlines', () => {
  it('contains 46 individually identified templates', () => { expect(HEADLINE_TEMPLATES).toHaveLength(46); expect(new Set(HEADLINE_TEMPLATES.map(t => t.id)).size).toBe(46); });
  it.each([
    ['thrashing', scored(6, 1), /big-win/], ['narrow', scored(1, 2), /narrow/], ['clean sheet', scored(4, 0), /clean/],
    ['high draw', scored(9, 9), /high-draw/], ['goalless', scored(0, 0), /zero/], ['draw', scored(1, 1), /draw/],
    ['walkover', { ...base, result: { status: 'final', outcome: 'home_win', forfeitedSide: 'away', homeScore: null, awayScore: null } }, /walkover/],
    ['big turnout', base, /big/], ['small turnout', { ...base, attendance: 6 }, /small/],
    ['squad-only (venue, never the title the poster already shows)', { ...base, awayName: null }, /full|played|big/], ['off-app', { ...scored(2, 3), offAppOpponent: true }, /opponent/],
    ['ratings open', base, /full|played|big/],
    ['losing MVP', { ...scored(1, 2), ratingsRevealed: true, mvp: { name: 'Maya', score: 88, dayRating: 8.8, raterCount: 3, voted: true, side: 'home' } }, /losing/],
    ['near perfect', { ...base, ratingsRevealed: true, mvp: { name: 'Xanku', score: 98, dayRating: 9.8, raterCount: 3, voted: true } }, /perfect/],
    ['rise', { ...base, ratingsRevealed: true, ratingHighlight: { kind: 'rise', subject: 'Maya', points: 6 } }, /rise/],
    ['sweep', { ...base, ratingsRevealed: true, ratingHighlight: { kind: 'sweep', subject: 'Black' } }, /sweep/],
  ] as const)('has factual options for %s', (_name, facts, expected) => {
    const choices = all(facts as HeadlineFacts); expect(choices.some(c => expected.test(c.templateId))).toBe(true);
    for (const c of choices) { expect(c.text.length).toBeLessThanOrEqual(HEADLINE_MAX_LENGTH); expect(c.text).not.toContain('—'); expect(c.text).not.toMatch(/comeback|late winner/i); }
  });
  it('moves through template, reported-score and revealed-ratings stages without leaking hidden facts', () => {
    const hidden = { ...base, mvp: { name: 'Secret', score: 99, dayRating: 9.9, raterCount: 4, voted: true } };
    expect(selectResultCardHeadline(hidden).stage).toBe('template'); expect(selectResultCardHeadline(hidden).text).not.toContain('Secret');
    expect(selectResultCardHeadline({ ...hidden, score: { home: 9, away: 9, pending: true } }).stage).toBe('score');
    expect(selectResultCardHeadline({ ...hidden, ratingsRevealed: true }).stage).toBe('ratings');
    expect(selectResultCardHeadline({ ...scored(1, 1), score: null, result: { status: 'final', homeScore: 9, awayScore: 9, outcome: 'draw', forfeitedSide: null } }).stage).toBe('template');
  });
  it('never repeats the owning squad previous card template or text, even when stages change', () => {
    let previous: ReturnType<typeof selectResultCardHeadline> | null = null;
    for (let ordinal = 0; ordinal < 2000; ordinal++) {
      const facts = ordinal % 3 === 0 ? base : ordinal % 3 === 1 ? scored(9, 9) : { ...base, ratingsRevealed: true, mvp: { name: 'Xanku', score: 98, dayRating: 9.8, raterCount: 4, voted: true } };
      const chosen = selectResultCardHeadline({ ...facts, matchId: String(ordinal), ordinal });
      expect(chosen).toEqual(selectResultCardHeadline({ ...facts, matchId: String(ordinal), ordinal }));
      expect(chosen.templateId).not.toBe(previous?.templateId); expect(chosen.text).not.toBe(previous?.text); previous = chosen;
    }
    for (const facts of [base, scored(9, 9), scored(0, 0), scored(6, 0)]) {
      const even = new Set(all({ ...facts }).filter((_, i) => i % 2 === 0).map(c => c.templateId));
      const odd = all({ ...facts }).filter((_, i) => i % 2 === 1).map(c => c.templateId);
      expect(odd.some(id => even.has(id))).toBe(false);
    }
  });
  it('bounds long names and does not reverse an off-app score', () => {
    const choices = all({ ...scored(2, 7), offAppOpponent: true, homeName: 'Home '.repeat(30), awayName: 'Visitors '.repeat(30), venueName: 'Long venue '.repeat(30) });
    for (const c of choices) { expect(c.text.length).toBeLessThanOrEqual(90); if (c.templateId.startsWith('opponent')) expect(c.text).toContain('2-7'); }
  });
});
