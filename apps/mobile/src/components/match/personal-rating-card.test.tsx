import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-image', () => ({ Image: () => createElement('img', { alt: 'Profile shirt artwork' }) }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
import { PersonalRatingCard } from './personal-rating-card';

describe('approved personal rating card', () => {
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
