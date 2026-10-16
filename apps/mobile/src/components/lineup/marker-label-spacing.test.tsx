import { Children, type ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-image', () => ({ Image: 'img' }));
import { LineupMarkerContent, DENSITY_FACTOR } from './marker-content';
import type { MatchPlayer } from '@campus-ball/shared/contract';

const player = { displayName: 'Dense Row', preferredPositions: [], rating: 100, jerseyNo: 17 } as unknown as MatchPlayer;
describe('pitch label footprints', () => {
  it.each(['roomy', 'standard', 'dense'] as const)('keeps full NO PREF and three-digit ratings within a tighter footprint (%s)', density => {
    const output = LineupMarkerContent({ player, colour: 'red', isViewer: false, density });
    const children = Children.toArray(output.props.children) as ReactElement<any>[];
    const position = children.find(child => child.props.children === 'NO PREF')!;
    const rating = children.find(child => child.props.children === 100)!;
    const p = StyleSheet.flatten(position.props.style);
    const r = StyleSheet.flatten(rating.props.style);
    const f = DENSITY_FACTOR[density];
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
    expect(rating.props.maxFontSizeMultiplier).toBe(1.2);
  });
});
