import { describe, expect, it } from 'vitest';

import { opponentAfterSquadChange, squadChangeClearedOpponent } from './opponent-choice';

const eastside = { id: 'squad-eastside', name: 'Eastside United' };

describe('opponentAfterSquadChange', () => {
  it('drops the opponent when you become that squad', () => {
    expect(opponentAfterSquadChange(eastside, 'squad-eastside')).toBeNull();
    expect(squadChangeClearedOpponent(eastside, 'squad-eastside')).toBe(true);
  });

  it('leaves a different opponent alone', () => {
    expect(opponentAfterSquadChange(eastside, 'squad-riverside')).toBe(eastside);
    expect(squadChangeClearedOpponent(eastside, 'squad-riverside')).toBe(false);
  });

  it('has nothing to do when no opponent was chosen', () => {
    expect(opponentAfterSquadChange(null, 'squad-eastside')).toBeNull();
    expect(squadChangeClearedOpponent(null, 'squad-eastside')).toBe(false);
  });
});
