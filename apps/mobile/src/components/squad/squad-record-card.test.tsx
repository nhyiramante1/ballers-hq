import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SquadRecordCard } from './squad-record-card';

describe('SquadRecordCard', () => {
  it('states W-D-L and keeps attributed omissions distinct from losses', () => {
    const markup = renderToStaticMarkup(<SquadRecordCard record={{ wins: 4, draws: 2, losses: 1, disputesRaised: 3, unreportedAsHome: 2 }} />);
    expect(markup).toContain('4-2-1');
    expect(markup).toContain('Wins · Draws · Losses');
    expect(markup).toContain('3 disputed as away · 2 unreported as home');
  });
});
