import { settledArrivalRating } from '@campus-ball/shared/rating';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-image', () => ({ Image: () => createElement('img', { alt: 'Profile shirt artwork' }) }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
import { PersonalRatingCard } from './personal-rating-card';

describe('approved personal rating card', () => {
  it('shows the adjusted day score, exact deduction and separate current rating', () => {
    const kickoffAt=new Date('2026-10-20T21:00Z');
    const adjustment=settledArrivalRating({rawEngineScore:86.75,raterCount:4,kickoffAt,firstCommittedAt:new Date(kickoffAt.getTime()-60_000),checkedInAt:new Date(kickoffAt.getTime()+45*60_000),attendance:'late'});
    const html=renderToStaticMarkup(<PersonalRatingCard data={{header:{title:'Late fixture',summary:'Home',date:'Tuesday'},displayName:'Test player',nickname:null,jerseyNo:17,squadName:'Home',day:7.5,current:81,adjustment}}/>);
    expect(html).toContain('Late 45 min · -5');expect(html).toContain('Before lateness 80 · Late deduction 5 · On the day 75');expect(html).toContain('Current overall rating');
  });
  it('keeps the real profile shirt and requires real data, with clearly labelled scales', () => {
    const html = renderToStaticMarkup(<PersonalRatingCard data={{
      header: { title: 'Actual match', summary: 'Home 3–1 Away', date: 'Actual date' },
      displayName: 'Actual player', nickname: 'ACTUAL', jerseyNo: 17, squadName: 'Our squad', day: 7.4, current: 73,
    }} />);
    for (const text of ['Actual match', 'Home 3–1 Away', 'Actual date', 'ACTUAL', 'Actual player', '17', '74', '73', 'Current overall rating']) expect(html).toContain(text);
    expect(html).not.toContain('/ 10');
    expect(html).not.toContain('7.4');
    expect(html).toContain('Profile shirt artwork');
    expect(html).not.toContain('From 4 teammates');
    expect(html).not.toContain('Alex Parker');
    expect(html).not.toContain('Share my rating');
  });
});
