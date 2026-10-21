import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { expect, it, vi } from 'vitest';
import { LineupMarkerContent, markerBox, compactLineupName, DENSITY_FACTOR } from '@/components/lineup/marker-content';
import { PlayerJersey } from '@/components/lineup/jersey';
import { TEAM_COLOUR_STYLE } from '@/components/lineup/team-colours';
import { ThemedText } from '@/components/themed-text';
import { Section } from '@/components/ui/section';
import { gameTeamFixture } from '@/screen-tests/fixtures/team-of-the-game';
import { GAME_TEAM_PHONE, GAME_TEAM_NUMBER_INK, compactPosterName, gameTeamPosterSize } from '../../../../web/src/og/team-of-the-game-layout';

vi.mock('expo-image', () => ({ Image: 'img' }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ backgroundElement: '#ffffff', border: '#a0a8a4', text: '#16221d' }) }));

function styles(element: ReactElement) {
  return StyleSheet.flatten((element.props as { style: StyleProp<TextStyle & ViewStyle> }).style);
}
function children(element: ReactElement) {
  return Children.toArray((element.props as { children?: ReactNode }).children).filter(isValidElement);
}

it('mirrors the actual roomy native marker dimensions, offsets and text shadows', async () => {
  const player = (await gameTeamFixture()).players[0]!, spec = GAME_TEAM_PHONE;
  const f = DENSITY_FACTOR.roomy;
  expect(spec.markerFactor).toBe(f);
  expect(markerBox(f)).toEqual({ width: spec.marker.width * f, height: spec.marker.height * f });
  const marker = LineupMarkerContent({ player, colour: 'green', isViewer: false, density: 'roomy', position: 'gk', ratingText: '86' });
  const [shirt, position, score, name] = children(marker);
  expect(styles(shirt!)).toMatchObject({ left: spec.shirt.left * f, top: spec.shirt.top * f, width: spec.shirt.width * f });
  expect(styles(position!)).toMatchObject({ left: spec.position.left * f, top: spec.position.top * f, width: spec.position.width * f,
    fontSize: spec.position.font * f, lineHeight: spec.position.line * f, color: 'rgba(255,255,255,0.58)' });
  expect(styles(score!)).toMatchObject({ right: spec.score.right * f, top: spec.score.top * f, width: spec.score.width * f,
    fontSize: spec.score.font * f, lineHeight: spec.score.line * f, textShadowRadius: spec.score.shadow * f, textShadowColor: '#07180d' });
  expect(styles(name!)).toMatchObject({ left: spec.name.left * f, top: spec.name.top * f, fontSize: spec.name.font * f,
    lineHeight: spec.name.line * f, textShadowRadius: spec.name.shadow * f, textShadowColor: '#07180d', color: '#ffffff', fontWeight: '800' });
  const noPreference = LineupMarkerContent({ player: { ...player, preferredPositions: [] }, colour: 'green', isViewer: false,
    density: 'roomy', position: 'gk', ratingText: null });
  expect(styles(children(noPreference)[1]!)).toMatchObject({ fontSize: spec.position.fallbackFont * f });
});

it('mirrors native contain-fit shirts, number placement and all six kit inks', () => {
  const spec = GAME_TEAM_PHONE, f = spec.markerFactor;
  for (const colour of ['green', 'white', 'blue', 'red', 'yellow', 'black'] as const) {
    const shirt = PlayerJersey({ colour, number: 12, scale: f });
    const [art, number] = children(shirt);
    expect(styles(shirt)).toMatchObject({ width: spec.shirt.width * f, height: spec.shirt.height * f });
    expect((art!.props as { contentFit: string }).contentFit).toBe('contain');
    const ink = styles(number!);
    expect(ink).toMatchObject({ color: GAME_TEAM_NUMBER_INK[colour], fontSize: spec.number.font * f, lineHeight: spec.number.line * f, marginTop: 2 * f });
    expect(GAME_TEAM_NUMBER_INK[colour]).toBe(TEAM_COLOUR_STYLE[colour].number);
    expect(((spec.shirt.height - spec.number.line - 2) / 2 + 2) * f).toBeCloseTo(spec.number.top * f);
  }
});

it('uses the app section spacing, radius and title scale rather than poster-specific styles', () => {
  const spec = GAME_TEAM_PHONE;
  expect(styles(Section({ title: 'Team of the Game' }))).toMatchObject({ padding: spec.cardPadding, borderWidth: spec.border, borderRadius: spec.cardRadius, gap: spec.gap });
  expect(styles(ThemedText({ type: 'section', children: 'Team of the Game' }))).toMatchObject({ fontSize: spec.title, lineHeight: spec.titleLine });
  const full = gameTeamPosterSize();
  expect(full.pitchWidth / full.scale).toBe(327);
  expect(full.pitchWidth / full.pitchHeight).toBeCloseTo(.7);
});

it('uses exactly the native compact player name rule', () => {
  for (const name of ['Marcus Hale', 'Jaden MacCarthy', '  Miles   Ferreira  ', 'Single', '', 'First Middle Last']) {
    expect(compactPosterName(name)).toBe(compactLineupName(name));
  }
});

it('mirrors the native filled-triangle colours and marker offsets', async () => {
  const player = (await gameTeamFixture()).players[0]!, f = GAME_TEAM_PHONE.markerFactor, spec = GAME_TEAM_PHONE.form;
  for (const direction of ['up', 'down'] as const) {
    const marker = LineupMarkerContent({ player, colour: 'green', isViewer: false, density: 'roomy', ratingText: '80', ratingFormDirection: direction });
    const triangle = children(marker)[3]!;
    expect(styles(triangle)).toMatchObject({ right: spec.right * f, top: spec.top * f, width: spec.width * f, lineHeight: spec.line * f, color: spec[direction] });
    expect((triangle.props as { children: string }).children).toBe(direction === 'up' ? '▲' : '▼');
  }
});
