import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));

import { ResourceRetry } from './resource-retry';

type RetryButton = ReactElement<{ label: string; tone: string; onPress: () => void }>;

function render(slot: 'squads' | 'venues', squadsFailed: boolean, venuesFailed: boolean) {
  const onRetrySquads = vi.fn();
  const onRetryVenues = vi.fn();
  const output = ResourceRetry({ slot, squadsFailed, venuesFailed, onRetrySquads, onRetryVenues });
  return { output: output as RetryButton | null, onRetrySquads, onRetryVenues };
}

describe('ResourceRetry', () => {
  it('renders no recovery when both resources are healthy', () => {
    expect(render('squads', false, false).output).toBeNull();
    expect(render('venues', false, false).output).toBeNull();
  });

  it('gives one primary to the failed resource and retries only that resource', () => {
    const squad = render('squads', true, false);
    expect(squad.output?.props).toMatchObject({ label: 'Try again', tone: 'primary' });
    squad.output?.props.onPress();
    expect(squad.onRetrySquads).toHaveBeenCalledOnce();
    expect(squad.onRetryVenues).not.toHaveBeenCalled();

    const venue = render('venues', false, true);
    expect(venue.output?.props).toMatchObject({ label: 'Try again', tone: 'primary' });
    venue.output?.props.onPress();
    expect(venue.onRetryVenues).toHaveBeenCalledOnce();
    expect(venue.onRetrySquads).not.toHaveBeenCalled();
  });

  it('coalesces two failures into the first visible primary and retries both', () => {
    const squad = render('squads', true, true);
    const venue = render('venues', true, true);

    expect(squad.output?.props.tone).toBe('primary');
    expect(venue.output).toBeNull();
    squad.output?.props.onPress();
    expect(squad.onRetrySquads).toHaveBeenCalledOnce();
    expect(squad.onRetryVenues).toHaveBeenCalledOnce();
  });
});
