import { describe, expect, it } from 'vitest';

import { vi } from 'vitest';

import { opponentAfterSquadChange, opponentChoices, squadChangeClearedOpponent } from './opponent-choice';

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

describe('opponentChoices', () => {
  it('uses ranked suggestions before typing and dedicated opponent search after two characters', async () => {
    const suggested = [{ id: 'suggested', reason: 'recent' as const }];
    const searched = [{ id: 'searched' }];
    const api = {
      suggestSquadOpponents: vi.fn(async () => suggested),
      searchSquadOpponents: vi.fn(async () => searched),
    };

    await expect(opponentChoices(api, 'home', '   ')).resolves.toBe(suggested);
    expect(api.suggestSquadOpponents).toHaveBeenCalledWith('home');
    expect(api.searchSquadOpponents).not.toHaveBeenCalled();

    await expect(opponentChoices(api, 'home', ' ea ')).resolves.toBe(searched);
    expect(api.searchSquadOpponents).toHaveBeenCalledWith('home', 'ea');
  });

  it('waits for a second typed character instead of replacing suggestions with broad search', async () => {
    const api = {
      suggestSquadOpponents: vi.fn(async () => []),
      searchSquadOpponents: vi.fn(async () => []),
    };

    await expect(opponentChoices(api, 'home', 'e')).resolves.toEqual([]);
    expect(api.suggestSquadOpponents).not.toHaveBeenCalled();
    expect(api.searchSquadOpponents).not.toHaveBeenCalled();
  });
});
