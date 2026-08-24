import { ActionButton } from '@/components/ui/action-button';

export type ResourceRetrySlot = 'squads' | 'venues';

/**
 * Exactly one recovery action when the create screen's required resources fail.
 *
 * The first failed field owns the primary. If both requests fail, the squad slot is first on
 * screen and retries both; rendering one primary beside each failure would recreate the
 * two-primary collision CV-103 is removing.
 */
export function ResourceRetry({
  slot,
  squadsFailed,
  venuesFailed,
  onRetrySquads,
  onRetryVenues,
}: {
  slot: ResourceRetrySlot;
  squadsFailed: boolean;
  venuesFailed: boolean;
  onRetrySquads: () => void;
  onRetryVenues: () => void;
}) {
  const owner: ResourceRetrySlot | null = squadsFailed ? 'squads' : venuesFailed ? 'venues' : null;
  if (slot !== owner) return null;

  return (
    <ActionButton
      label="Try again"
      tone="primary"
      onPress={() => {
        if (squadsFailed) onRetrySquads();
        if (venuesFailed) onRetryVenues();
      }}
    />
  );
}
