import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MOBILE = (...parts: string[]) => join(process.cwd(), 'apps', 'mobile', 'src', ...parts);
const detail = readFileSync(MOBILE('app', 'competition', '[id].tsx'), 'utf8');
const fixtures = readFileSync(MOBILE('components', 'organiser', 'fixture-list.tsx'), 'utf8');
const table = readFileSync(MOBILE('components', 'organiser', 'league-table.tsx'), 'utf8');

/**
 * The pure tests prove ordering and grouping. These guards prove the league screen actually uses
 * that result and carries C4's crests and the owner's two-line-name rule into both list surfaces.
 * They live in the web project because Node's filesystem types are intentionally absent on mobile.
 */
describe('the league fixtures-list presentation is wired into the screen', () => {
  it('renders the ordered round model through the dedicated compact list', () => {
    expect(detail).toContain('roundsForList(fixturesByRound(detail.fixtures))');
    expect(detail).toContain('<FixtureRoundList key={round.round} detail={detail} round={round} />');
    expect(fixtures).toContain('fixturesByDay(round.fixtures)');
  });

  it('carries squad crests and two-line names through fixtures and the table', () => {
    expect(fixtures.match(/<SquadCrestMark/g)).toHaveLength(2);
    expect(fixtures.match(/numberOfLines=\{2\}/g)).toHaveLength(2);
    expect(detail).toContain('crestFor={(squadId) => squadCrestFor(detail, squadId)}');
    expect(table).toContain('<SquadCrestMark name={row.squadName} crest={crestFor?.(row.squadId) ?? null} size={22} />');
    expect(table).toContain('numberOfLines={2}');
  });
});
