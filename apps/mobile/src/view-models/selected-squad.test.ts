import { LEGACY_SQUAD_HANDLE } from '@campus-ball/shared/squad';
import type { Squad } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { resolveCreateSquad, resolveSelectedSquad, showsSquadSwitcher } from './selected-squad';

const squad = (id: string, handle: string, memberCount = 1): Squad =>
  ({
    id,
    name: handle,
    handle,
    memberCount,
    isArchived: false,
    isOwner: false,
    viewerRole: "member",
    timezone: "America/Detroit",
    visibility: "public",
  }) as Squad;

const legacy = squad('b-legacy', LEGACY_SQUAD_HANDLE, 12);
const mandem = squad('a-mandem', 'mandem-fc', 1);

describe('resolveSelectedSquad', () => {
  it('lets an explicit route request overrule a different stored squad', () => {
    expect(resolveSelectedSquad([legacy, mandem], legacy.id, legacy.id, mandem.id)?.id).toBe(mandem.id);
  });

  it('ignores a requested squad the viewer has left', () => {
    expect(resolveSelectedSquad([legacy, mandem], mandem.id, null, 'gone')?.id).toBe(mandem.id);
  });

  it('shows the squad you chose', () => {
    expect(resolveSelectedSquad([legacy, mandem], 'a-mandem')?.id).toBe('a-mandem');
  });

  /**
   * **The trap the whole function exists for.** `orderMySquads` sorts by member count, so a
   * default of "first in the list" would make the tab change squads because *somebody else*
   * joined one. The legacy squad here has twelve members and Mandem has one — an ordering-derived
   * default would pick legacy for the wrong reason and then move on its own.
   */
  it('does not derive the default from anything another person can change', () => {
    const busy = squad('a-mandem', 'mandem-fc', 99);

    expect(resolveSelectedSquad([legacy, busy], null)?.handle).toBe(LEGACY_SQUAD_HANDLE);
    // Same input, one member count changed by somebody else. The answer must not move.
    expect(resolveSelectedSquad([legacy, mandem], null)?.handle).toBe(LEGACY_SQUAD_HANDLE);
  });

  it('falls back to the legacy squad when nothing is stored', () => {
    expect(resolveSelectedSquad([mandem, legacy], null)?.handle).toBe(LEGACY_SQUAD_HANDLE);
  });

  /** Leaving a squad you had selected must not strand the tab on one you cannot see. */
  it('falls back again when the stored squad is one you have left', () => {
    expect(resolveSelectedSquad([legacy], 'a-mandem')?.handle).toBe(LEGACY_SQUAD_HANDLE);
  });

  /**
   * **The owner's "Manage takes you to the last squad you were on".** The Squad tab holds its own
   * `selectedId` and stays mounted while `squad/manage` is pushed over it, so a squad switched in
   * Manage writes the store while the tab's copy goes stale. Passing `selectedId ?? stored` — as
   * that call site did — made the stale copy win, and the two surfaces disagreed from then on.
   * The store is the shared truth precisely because it is what the *other* screen reads.
   */
  it('lets the stored choice overrule a screen that has gone stale', () => {
    expect(resolveSelectedSquad([legacy, mandem], 'a-mandem', 'b-legacy')?.id).toBe('a-mandem');
  });

  /** The local choice is still the answer before anything has been persisted. */
  it('uses a local choice when nothing is stored yet', () => {
    expect(resolveSelectedSquad([legacy, mandem], null, 'a-mandem')?.id).toBe('a-mandem');
  });

  /** A stored squad you have since left must not shadow a local choice that is still valid. */
  it('skips a stored squad you have left in favour of a local one you have not', () => {
    expect(resolveSelectedSquad([legacy, mandem], 'gone', 'a-mandem')?.id).toBe('a-mandem');
  });

  /**
   * Only reachable if CV-67's guard breaks, since the legacy squad cannot be left. Sorted by id
   * rather than by name or member count — the one ordering nobody else's action can change.
   */
  it('uses the lowest id as a last resort, not the busiest squad', () => {
    const two = [squad('z-second', 'second', 50), squad('a-first', 'first', 1)];

    expect(resolveSelectedSquad(two, null)?.id).toBe('a-first');
  });

  /** CV-67 makes this unreachable. If it is ever hit, the guard has broken. */
  it('returns nothing for no squads rather than inventing one', () => {
    expect(resolveSelectedSquad([], null)).toBeNull();
  });
});

describe('showsSquadSwitcher', () => {
  it('hides at one squad, which is where everybody is today', () => {
    expect(showsSquadSwitcher([legacy])).toBe(false);
  });

  it('appears once there is a second', () => {
    expect(showsSquadSwitcher([legacy, mandem])).toBe(true);
  });
});

describe('resolveCreateSquad', () => {
  it('honours the viewed Squad route ahead of a different stored choice', () => {
    expect(resolveCreateSquad([legacy, mandem], mandem.id, null, legacy.id)?.id).toBe(mandem.id);
  });

  it('keeps an in-form choice when there is no route instruction', () => {
    expect(resolveCreateSquad([legacy, mandem], null, mandem.id, legacy.id)?.id).toBe(mandem.id);
  });

  it('ignores stale route, current, and stored ids that are no longer memberships', () => {
    expect(resolveCreateSquad([legacy], 'left-route', 'left-current', 'left-stored')?.id).toBe(legacy.id);
  });
});
