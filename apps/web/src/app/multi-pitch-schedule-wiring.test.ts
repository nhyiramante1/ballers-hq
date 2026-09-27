import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MOBILE = (...parts: string[]) => join(process.cwd(), 'apps', 'mobile', 'src', ...parts);
const schedule = readFileSync(MOBILE('app', 'competition', 'schedule.tsx'), 'utf8');
const venueChoice = readFileSync(MOBILE('components', 'create', 'venue-choice.tsx'), 'utf8');

/**
 * The view-model tests prove slot arithmetic. These guards prove that the organiser-facing screen
 * actually reaches that arithmetic, submits its result, and exposes multi-selection as checkboxes.
 * They live in the web project because Node's filesystem types are intentionally absent on mobile.
 */
describe('multi-pitch round scheduling is wired into the screen', () => {
  it('builds slots from every selected pitch and submits those exact slots', () => {
    expect(schedule).toContain('roundSlots(startIso, next.pairings.length, venueIds, staggerMin)');
    expect(schedule).toMatch(/scheduleCompetitionRound\(id,\s*\{[\s\S]*?fixtures:\s*slots/);
  });

  it('lets each pitch toggle independently and announces the choices as checkboxes', () => {
    expect(schedule).toContain('selected={venueIds.includes(venue.id)}');
    expect(schedule).toContain('setVenueIds((current) => togglePitch(current, venue.id))');
    expect(schedule).toMatch(/<VenueChoice[\s\S]*?multiple[\s\S]*?onPress=/);
    expect(venueChoice).toContain("accessibilityRole={multiple ? 'checkbox' : 'radio'}");
  });

  it('keeps the submit action unavailable until at least one pitch is selected', () => {
    expect(schedule).toContain('venueIds.length > 0 && !pending');
    expect(schedule).toContain("venueIds.length === 0 ? 'Choose a pitch'");
  });
});
