import { Children, type ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-image', () => ({ Image: 'img' }));
import { LineupMarkerContent, DENSITY_FACTOR, markerLabel } from './marker-content';
import type { MatchPlayer } from '@campus-ball/shared/contract';
import { lineupMarkerCoordinates, type LineupMarker } from '@campus-ball/shared/lineup';
import { angledPoint, ownHalfAcrossPitch } from '@/view-models/angled-pitch';

const player = { displayName: 'Dense Row', preferredPositions: [], rating: 100, jerseyNo: 17 } as unknown as MatchPlayer;
describe('pitch label footprints', () => {
  it.each((['roomy', 'standard', 'dense'] as const).flatMap(density => [0.72, 1].map(scale => ({ density, scale }))))('keeps full NO PREF and three-digit ratings within a tighter footprint ($density, $scale)', ({ density, scale }) => {
    const output = LineupMarkerContent({ player, colour: 'red', isViewer: false, density, scale });
    const children = Children.toArray(output.props.children) as ReactElement<any>[];
    const position = children.find(child => child.props.children === 'NO PREF')!;
    const rating = children.find(child => child.props.children === 100)!;
    const p = StyleSheet.flatten(position.props.style);
    const r = StyleSheet.flatten(rating.props.style);
    const f = DENSITY_FACTOR[density] * scale;
    // A five-player row at phone width gives about 60 points between markers.
    const labelStart = p.left;
    const ratingEnd = 72 * f - r.right;
    expect(ratingEnd - labelStart).toBeLessThan(52 * f + 0.001);
    expect(p.width).toBeGreaterThanOrEqual(28 * f);
    expect(r.width).toBeGreaterThanOrEqual(18 * f);
    expect(r.color).toBe('#ffffff');
    expect(r.fontSize).toBeLessThan(10 * f);
    expect(position.props.numberOfLines).toBe(1);
    expect(rating.props.numberOfLines).toBe(1);
    expect(position.props.adjustsFontSizeToFit).toBe(true);
    expect(position.props.maxFontSizeMultiplier).toBe(1.2);
    expect(rating.props.adjustsFontSizeToFit).toBe(true);
    expect(rating.props.maxFontSizeMultiplier).toBe(1.2);
  });
  it.each(['gk', 'def', 'mid', 'fwd'] as const)('retains the ordinary %s abbreviation and font size', preferred => {
    const output = LineupMarkerContent({ player: { ...player, preferredPositions: [preferred] }, colour: 'red', isViewer: false });
    const position = (Children.toArray(output.props.children) as ReactElement<any>[])
      .find(child => child.props.children === preferred.toUpperCase())!;
    expect(StyleSheet.flatten(position.props.style).fontSize).toBe(7);
    expect(position.props.numberOfLines).toBe(1);
  });
  it('keeps full rating and preference in the outer marker announcement', () => {
    expect(markerLabel(player, true)).toBe('Dense R., rating 100, prefers no position, you');
  });
  it.each([false, true])('separates five midfielders at 360px phone width (angled: %s)', angled => {
    // Screen padding 32 + Section padding 32 + border 2; angled stage has 1% inset per side.
    const stageWidth = (360 - 66) * (angled ? 0.98 : 1);
    const row: LineupMarker[] = Array.from({ length: 5 }, (_, index) => ({ id: String(index), team: 'a', position: 'mid', ordinal: index + 1 }));
    const boxes = row.map(marker => {
      const coordinates = lineupMarkerCoordinates(marker, row);
      const acrossPitch = { ...coordinates, yPercent: ownHalfAcrossPitch(coordinates.yPercent) };
      const point = angled ? angledPoint(acrossPitch) : { ...acrossPitch, scale: 1 };
      const output = LineupMarkerContent({ player, colour: 'red', isViewer: false, scale: point.scale });
      const children = Children.toArray(output.props.children) as ReactElement<any>[];
      const p = StyleSheet.flatten(children.find(child => child.props.children === 'NO PREF')!.props.style);
      const r = StyleSheet.flatten(children.find(child => child.props.children === 100)!.props.style);
      const markerLeft = stageWidth * point.xPercent / 100 - 36 * point.scale;
      return { left: markerLeft + p.left, right: markerLeft + 72 * point.scale - r.right };
    });
    for (let index = 1; index < boxes.length; index++) expect(boxes[index]!.left - boxes[index - 1]!.right).toBeGreaterThan(1);
  });
});
