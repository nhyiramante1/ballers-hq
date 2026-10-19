import { canRemoveFromHistory } from '@campus-ball/shared/history-visibility';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { useState } from 'react';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { AlertDialog } from '@/components/ui/alert-dialog';

export function RemoveHistoryControl({ match, now, pending, onRemove }: {
  match: MatchDetail; now: Date; pending: boolean; onRemove: () => Promise<unknown>;
}) {
  const [confirming, setConfirming] = useState(false);
  if (match.hiddenFromHistoryAt) return <ThemedText themeColor="textSecondary">Removed from history. The match record is kept.</ThemedText>;
  const availableAt = match.viewer.historyRemovalAvailableAt ?? null;
  if (!canRemoveFromHistory({ cancelled: match.status === 'cancelled', controller: availableAt != null,
    availableAt, hiddenAt: match.hiddenFromHistoryAt, now })) return null;
  return <>
    <ActionButton label="Remove from history" tone="secondary" disabled={pending} onPress={() => setConfirming(true)} />
    {confirming && <AlertDialog title="Remove from history?"
      message="Hide this cancelled match from everyone’s Home, squad and player history. The match record is kept. This cannot be undone."
      onDismiss={() => { if (!pending) setConfirming(false); }} actions={[
        { label: 'Keep in history', onPress: () => setConfirming(false) },
        { label: 'Remove from history', emphasis: 'destructive', onPress: () => { setConfirming(false); void onRemove(); } },
      ]} />}
  </>;
}
