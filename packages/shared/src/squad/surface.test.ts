import { describe, expect, it } from 'vitest';
import type { Squad, SquadSearchResult } from "../contract";

import {
  LEGACY_SQUAD_HANDLE,
  canLeaveSquad,
  markJoined,
  orderMySquads,
  squadNameRefusal,
} from "./index";

const squad = (overrides: Partial<Squad> & { id: string }): Squad =>
  ({
    name: overrides.id,
    handle: overrides.id,
    memberCount: 1,
    isArchived: false,
    isOwner: false,
    viewerRole: "member",
    timezone: "America/Detroit",
    visibility: "public",
    ...overrides,
  }) as Squad;

const result = (overrides: Partial<SquadSearchResult> & { id: string }): SquadSearchResult =>
  ({ name: overrides.id, handle: overrides.id, memberCount: 1, ...overrides }) as SquadSearchResult;

describe('markJoined', () => {
  /**
   * Search is global — a stranger sees every squad — so your own come back like anybody's.
   * Offering to join one you are in fails server-side, and an error is a poor way to learn
   * something the client already knew.
   */
  it('marks the squads you are already in', () => {
    const rows = markJoined(
      [result({ id: 'mandem' }), result({ id: 'temu' })],
      [squad({ id: 'temu' })],
    );

    expect(rows.map((row) => [row.id, row.joined])).toEqual([['mandem', false], ['temu', true]]);
  });

  it('keeps every result, so joining is never the only way to see one', () => {
    expect(markJoined([result({ id: 'a' })], []).map((r) => r.id)).toEqual(['a']);
  });
});

describe('squadNameRefusal', () => {
  it('accepts an ordinary name', () => {
    expect(squadNameRefusal('Mandem FC')).toBeNull();
  });

  /** `createSquadInput` is `min(2).max(40)`; these are its bounds, not a second opinion. */
  it('refuses names the server would refuse on length', () => {
    expect(squadNameRefusal('a')).not.toBeNull();
    expect(squadNameRefusal('x'.repeat(41))).not.toBeNull();
    expect(squadNameRefusal('x'.repeat(40))).toBeNull();
  });

  it('trims before measuring, so spaces cannot pad a name to length', () => {
    expect(squadNameRefusal('  a  ')).not.toBeNull();
  });

  /**
   * The one that is not obvious. `normalizeSquadHandle` is lossy and ASCII-only, so a name in
   * another script normalises to an empty handle and `createSquad` refuses it. Catching it here
   * is the difference between being told before the round trip rather than after.
   */
  it('refuses a name that normalises to no handle at all', () => {
    expect(squadNameRefusal('!!!')).toBe('That name has no letters or numbers in it.');
    expect(squadNameRefusal('футбол')).toBe('That name has no letters or numbers in it.');
  });
});

describe('orderMySquads', () => {
  it('puts the squad with people in it first, and breaks ties by name', () => {
    const ordered = orderMySquads([
      squad({ id: 'quiet', name: 'Quiet', memberCount: 1 }),
      squad({ id: 'busy', name: 'Busy', memberCount: 9 }),
      squad({ id: 'also', name: 'Also', memberCount: 1 }),
    ]);

    expect(ordered.map((s) => s.name)).toEqual(['Busy', 'Also', 'Quiet']);
  });

  it('does not mutate what it was given', () => {
    const input = [squad({ id: 'a', memberCount: 1 }), squad({ id: 'b', memberCount: 2 })];
    orderMySquads(input);
    expect(input.map((s) => s.id)).toEqual(['a', 'b']);
  });
});

describe("canLeaveSquad", () => {
  it("allows the original squad now that joining it is explicit", () => {
    expect(canLeaveSquad({ handle: LEGACY_SQUAD_HANDLE })).toBe(true);
  });

  it("allows an ordinary squad", () => {
    expect(canLeaveSquad({ handle: "mandem-fc" })).toBe(true);
  });

  /**
   * The guard is on the handle, so a squad merely *named* after the app is still leavable —
   * which is reachable, because `createSquad` rejects only a handle collision and CV-45 records
   * that the app name leaked into squad data already.
   */
  it("allows a squad that shares the app's name but not its handle", () => {
    expect(canLeaveSquad({ handle: "calvin-ballers-2" })).toBe(true);
  });
});
