import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MOBILE = (...parts: string[]) => join(process.cwd(), 'apps', 'mobile', 'src', ...parts);
const schedule = readFileSync(MOBILE('app', 'competition', 'schedule.tsx'), 'utf8');
const create = readFileSync(MOBILE('app', 'create.tsx'), 'utf8');
const venueChoice = readFileSync(MOBILE('components', 'create', 'venue-choice.tsx'), 'utf8');
const venueList = readFileSync(MOBILE('components', 'create', 'venue-list.tsx'), 'utf8');

/**
 * The view-model tests prove the rules. These guards prove the organiser-facing screen reaches them.
 * They live in the web project because Node's filesystem types are intentionally absent on mobile.
 *
 * **L1 (owner, 2026-09-27) replaced the one-kickoff screen:** the organiser now sets each fixture's
 * venue and kickoff, and a venue may host several fixtures at once. The multi-venue fill-in survives
 * as an optional shortcut that writes into those rows.
 */
describe('round scheduling is wired into the screen', () => {
  it('submits each fixture exactly as the organiser set it', () => {
    expect(schedule).toMatch(/scheduleCompetitionRound\(id,\s*\{[\s\S]*?fixtures:\s*fixtures\.map/);
    expect(schedule).toContain('kickoffIsoFromParts(draft.kickoff, TIMEZONE)');
  });

  it('keeps Schedule unavailable until every fixture has a venue and a kickoff — and checks nothing else', () => {
    expect(schedule).toContain('roundDraftsReady(fixtures)');
    expect(schedule).not.toMatch(/pitchClash|overlap/i);
  });

  it('starts every fixture with no venue chosen, so the app picks nothing', () => {
    expect(schedule).toContain('venueId: null');
  });

  it('starts fresh drafts when navigation changes to another competition or round', () => {
    expect(schedule).toContain('setDrafts(Array.from(');
    expect(schedule).toContain('}, [fixtureCount, id, round]);');
    expect(schedule).not.toContain('current.length === fixtureCount');
  });

  it('fills the rows from every selected venue when the organiser asks, as checkboxes', () => {
    expect(schedule).toContain('roundSlots(startIso, next.pairings.length, fillVenueIds, fillGapMin)');
    expect(schedule).toContain('setFillVenueIds((current) => togglePitch(current, venue.id))');
    // Squad pitches (2026-09-28): the fill-in list is the shared VenueList, which hands `multiple` to each row.
    expect(schedule).toMatch(/<VenueList[\s\S]*?multiple[\s\S]*?onToggle=/);
    expect(venueList).toMatch(/<VenueChoice[\s\S]*?multiple=\{multiple\}/);
    expect(venueChoice).toContain("accessibilityRole={multiple ? 'checkbox' : 'radio'}");
  });

  it('adds accepted entrants\' pitches and identifies their origin in each fixture picker', () => {
    expect(schedule).toContain('mergeVenues(pitches, found.venues ?? [])');
    expect(schedule).toContain('venueChipLabel(venue)');
    expect(schedule).toContain('accessibilityLabel={`${venue.name}, ${venueSubtitle(venue)}`}');
  });
});

describe('squad-pitch creation is reachable from match creation', () => {
  it('keeps the add control mounted when the venue list is empty', () => {
    expect(create).toMatch(/venues\.length === 0 &&[\s\S]*?<VenueList[\s\S]*?onAddPitch=/);
    expect(create).not.toContain(') : venues.length === 0 ? (');
  });
});
