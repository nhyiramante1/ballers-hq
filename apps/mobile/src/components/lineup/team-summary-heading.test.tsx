import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { ThemedText } from '@/components/themed-text';
import { TeamSummaryHeading } from './team-summary-heading';

type TestElement = ReactElement<Record<string, unknown> & { children?: unknown }>;

function collectByType(node: unknown, type: unknown): TestElement[] {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap((child) => collectByType(child, type));
  if (typeof node !== 'object') return [];
  const element = node as TestElement;
  return [
    ...(element.type === type ? [element] : []),
    ...collectByType(element.props?.children, type),
  ];
}

describe('TeamSummaryHeading', () => {
  it('keeps the worst-case name and average on separate lines', () => {
    const output = TeamSummaryHeading({
      label: 'Fluorescent yellow',
      playerCount: 12,
      average: 100,
      jerseyColour: '#ffff00',
      borderColour: '#999900',
    });
    const text = collectByType(output, ThemedText);
    const children = output.props.children as TestElement[];
    const copy = children[1];

    expect(text.map((entry) => entry.props.children)).toEqual([
      'Fluorescent yellow team',
      '12 players · avg 100',
    ]);
    expect(copy.props.style).toMatchObject({ flex: 1, minWidth: 0 });
    expect(text[0]?.props.numberOfLines).toBeUndefined();
    expect(output.props.accessible).toBe(true);
    expect(output.props.accessibilityLabel).toBe(
      'Fluorescent yellow team, 12 players, average 100',
    );
  });

  it('does not invent an average while ratings are unavailable', () => {
    const output = TeamSummaryHeading({
      label: 'White',
      playerCount: 2,
      average: null,
      jerseyColour: '#ffffff',
      borderColour: '#999999',
    });

    expect(collectByType(output, ThemedText).map((entry) => entry.props.children)).toEqual([
      'White team',
      '2 players',
    ]);
  });

  it('uses singular player copy in visible and accessible labels', () => {
    const output = TeamSummaryHeading({
      label: 'White',
      playerCount: 1,
      average: 80,
      jerseyColour: '#ffffff',
      borderColour: '#999999',
    });

    expect(collectByType(output, ThemedText).map((entry) => entry.props.children)).toEqual([
      'White team',
      '1 player · avg 80',
    ]);
    expect(output.props.accessibilityLabel).toBe('White team, 1 player, average 80');
  });
});
