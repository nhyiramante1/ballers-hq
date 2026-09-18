import type { MatchPlayer } from '@campus-ball/shared/contract';
import { Children, createElement, type ReactElement } from 'react';
import { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

// The pitch marker renders the jersey artwork through `expo-image`, which reads `__DEV__` at
// module load — so this suite fails at *collection* without the mock, not at any assertion.
// Same trap and same fix as roster-row.test.tsx and rating-crest.test.tsx.
vi.mock('expo-image', () => ({ Image: 'Image' }));
// This suite invokes the component as a plain function rather than rendering it, so React's
// hook dispatcher is absent and any `useContext` throws. The pitch reads the theme to choose
// its turf variant; the value it gets does not matter here, only that asking does not crash.
vi.mock('@/providers/theme-preference-provider', () => ({
  useThemePreference: () => ({ mode: 'dark' }),
}));

import { FormationPitch, compactPreferredPosition, type PlayerMarkerInteraction } from './formation-pitch';

// Gesture Handler's native entry point is not executable in Vitest. The formation tests only
// inspect the pitch's React element ordering, so a transparent detector is the correct boundary.
vi.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: ReactElement }) => children,
  Gesture: { Pan: vi.fn() },
}));

describe('compactPreferredPosition', () => {
  it('uses a deliberate readable fallback instead of a dash glyph', () => {
    expect(compactPreferredPosition(null)).toBe('NO PREF');
  });

  it('keeps the existing position vocabulary compact on the pitch', () => {
    expect(compactPreferredPosition('gk')).toBe('GK');
  });
});

describe('FormationPitch editing layers', () => {
  it('shows the full pitch before the first assignment when it is being edited', () => {
    const pending = FormationPitch({
      players: [], viewerId: null, generated: false,
    }) as ReactElement<{ children: ReactElement[] }>;
    const editing = FormationPitch({
      players: [], viewerId: null, generated: false, editing: true,
    }) as ReactElement<{ children: ReactElement[] }>;

    /*
      **The difference is the assertion**, and it is stated as one rather than as two totals.
      The totals have moved twice for reasons that had nothing to do with this rule — a flat green
      rectangle became a grass image in 2026-08-26, and turf and markings became a single tilting
      surface in 2026-09-14 — and each time a true statement failed. What is actually being claimed
      is that a pending pitch carries exactly one extra layer, the "not ready" copy.
    */
    const editingLayers = Children.toArray(editing.props.children).length;
    const pendingLayers = Children.toArray(pending.props.children).length;
    expect(pendingLayers - editingLayers).toBe(1);
    expect(editingLayers).toBeGreaterThan(0);

    /*
      **And the extra layer has to say something.** The relative assertion above survives replacing
      the pending message with an empty `View` — Codex Third replayed exactly that and it passed
      4/4. A layer count cannot tell a message from a blank box, so the words are asserted too.
    */
    const pendingText = JSON.stringify(pending, (key, value) => (key === '_owner' ? undefined : value));
    const editingText = JSON.stringify(editing, (key, value) => (key === '_owner' ? undefined : value));
    expect(pendingText).toContain('Lineup not ready');
    expect(editingText).not.toContain('Lineup not ready');
  });

  it('keeps tactical-zone hit targets behind directly interactive player markers', () => {
    const player = {
      id: 'player-1',
      userId: 'user-1',
      displayName: 'Jonah Reyes',
      team: 'b',
      lineupSlot: { position: 'def', ordinal: 0 },
      preferredPositions: ['def'],
      jerseyNo: 6,
      rating: 82,
    } as MatchPlayer;
    const interaction: PlayerMarkerInteraction = {
      selected: false,
      dragging: false,
      onPress: vi.fn(),
      onDrop: vi.fn(),
      onDragStart: vi.fn(),
      onDragMove: vi.fn(),
      onDragEnd: vi.fn(),
    };
    const overlay = createElement(View, { testID: 'zone-overlay' });
    const output = FormationPitch({
      players: [player],
      viewerId: null,
      generated: true,
      editing: true,
      overlay,
      playerInteraction: () => interaction,
    }) as ReactElement<{ children: ReactElement[] }>;
    // Surface, overlay and markers share one stage so the angled pitch and its markers agree.
    const stage = (Children.toArray(output.props.children) as ReactElement<{ children: ReactElement[] }>[])
      .find((child) => Children.toArray(child.props.children).some((inner) =>
        (inner as ReactElement<{ testID?: string }>).props?.testID === 'zone-overlay'));
    const children = Children.toArray(stage?.props.children) as ReactElement<{
      testID?: string;
      player?: MatchPlayer;
      interaction?: PlayerMarkerInteraction;
    }>[];
    const overlayIndex = children.findIndex((child) => child.props.testID === 'zone-overlay');
    const markerIndex = children.findIndex((child) => child.props.player?.id === player.id);

    expect(overlayIndex).toBeGreaterThanOrEqual(0);
    expect(markerIndex).toBeGreaterThan(overlayIndex);
    expect(children[markerIndex]?.props.interaction).toBe(interaction);
  });
});
