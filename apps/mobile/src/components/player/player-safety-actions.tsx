import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Spacing } from '@/constants/theme';
import { type PlayerBlockState, showsReportPlayer } from '@/view-models/player';

/**
 * Report, Block and Unblock for one player — CV-182, replacing a source guard.
 *
 * **Why this exists as a component at all.** `player-report-gating.test.ts` read this screen's
 * source with `readFileSync` and asserted the Report control sat inside
 * `showsReportPlayer(blockState) && (…)`. `showsReportPlayer` was already a pure, tested function;
 * the guard existed only to prove **the screen composed it correctly**, which no test could do
 * while the decision lived in a JSX expression inside an unrenderable screen.
 *
 * **The conversion does not make composition testable — it makes it smaller.** What a reviewer had
 * to trust was an arbitrary expression somebody could replace with `true`. What they must trust now
 * is that the screen passes `blockState`, which is a **required, typed prop**: TypeScript refuses
 * the call without it, and the gating itself is exercised here as an ordinary function.
 *
 * That trade is the whole point. Five guards of that class have gone red on refactors that
 * preserved behaviour, and one was **vacuously true** — an escaping slip meant it could never
 * match, so it passed on the exact regression it existed to catch.
 *
 * **A pure function of its props**, as `RosterRow` and `RsvpControl` already are and for the reason
 * `RosterRow` records: the mobile test project has no renderer, so anything stateful placed here
 * would be unreachable to a test. The screen keeps the API calls and the block confirmation; this
 * decides only what is on screen.
 */
export function PlayerSafetyActions({
  isSelf,
  blockState,
  busy,
  error,
  onReport,
  onBlock,
  onUnblock,
}: {
  /**
   * Null while viewer identity is unavailable. Only a known self hides the actions: Report and Block
   * must stay reachable on everyone else (App Review 1.2), and the server refuses a self-target anyway.
   */
  isSelf: boolean | null;
  blockState: PlayerBlockState;
  /** True while a block or unblock is in flight; disables the control and names the state. */
  busy: boolean;
  error?: string | null;
  onReport: () => void;
  /** The person asked to block. The screen owns the confirmation and the request. */
  onBlock: () => void;
  onUnblock: () => void;
}) {
  if (isSelf === true) return null;
  return (
    <View style={styles.safetyActions}>
      {showsReportPlayer(blockState) && (
        <ActionButton label="Report player" tone="warning" onPress={onReport} />
      )}
      {/*
        **One control that names the state you are in, not a pair.** Two buttons would let a screen
        offer Block and Unblock at once, which is the confusion CV-156 existed to end. Unblock is
        not destructive, so it carries the ordinary tone and no confirmation — the warning tone and
        the alert belong to the action that cuts somebody off.
      */}
      {blockState === 'unknown' ? (
        /* Neither control, because either would be a claim about a state we could not read. */
        <ThemedText type="small" themeColor="textSecondary">
          Could not check whether you have blocked this player. Reopen the profile to try again.
        </ThemedText>
      ) : blockState === 'blocked' ? (
        <ActionButton
          label={busy ? 'Unblocking…' : 'Unblock player'}
          tone="secondary"
          disabled={busy}
          onPress={onUnblock}
        />
      ) : (
        <ActionButton
          label={busy ? 'Blocking…' : 'Block player'}
          tone="warning"
          disabled={busy}
          onPress={onBlock}
        />
      )}
      {error && <ThemedText type="small" themeColor="warning">{error}</ThemedText>}
    </View>
  );
}

const styles = StyleSheet.create({
  safetyActions: { gap: Spacing.one, marginTop: Spacing.two },
});
