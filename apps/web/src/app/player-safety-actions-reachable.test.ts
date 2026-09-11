import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PLAYER_SCREEN = join(process.cwd(), 'apps', 'mobile', 'src', 'app', 'player', '[id].tsx');

/**
 * **Reachability only — CV-182, and deliberately much smaller than what it replaces.**
 *
 * The deleted `player-report-gating.test.ts` did two jobs. **The decision half is gone for good**:
 * `PlayerSafetyActions` is a pure function of its props and `player-safety-actions.test.tsx` runs
 * the gating as an ordinary test, so no source read is needed to know Report is gated.
 *
 * **The reachability half cannot go yet, and deleting it with the rest was the review's finding.**
 * Removing `<PlayerSafetyActions />` from the screen entirely left the full suite green: with
 * Report, Block and Unblock all absent, nothing failed. The old guard would have caught that —
 * no Report control means no gated Report control.
 *
 * **This asserts mounting and nothing else.** It does not name a label, a tone, a prop order or an
 * expression shape, so the refactors that turned the old guard red — a copy change, a reordered
 * prop, a reformatted callback — leave it alone. The one thing it pins is the one thing a component
 * test provably cannot reach.
 *
 * **It should be deleted by CV-183**, which proposes a renderer for the mobile project. With one,
 * mounting becomes an ordinary assertion and this file has no reason to exist.
 */
describe('the player screen mounts its safety actions — CV-182', () => {
  it('renders PlayerSafetyActions, so Report and Block are reachable at all', () => {
    const source = readFileSync(PLAYER_SCREEN, 'utf8').replace(/\s+/g, ' ');

    expect(/<PlayerSafetyActions\b/.test(source)).toBe(true);
  });

  /**
   * **The prop is the contract.** The conversion's whole claim is that composition shrank from an
   * arbitrary expression to a required typed prop; a screen that mounted the component without the
   * state it decides on would defeat that, and TypeScript alone would not say so here.
   */
  it('hands it the resolved block state it decides on', () => {
    const source = readFileSync(PLAYER_SCREEN, 'utf8').replace(/\s+/g, ' ');

    expect(/<PlayerSafetyActions\b[^>]*blockState=/.test(source)).toBe(true);
  });
});
