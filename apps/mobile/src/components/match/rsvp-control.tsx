import { ArrangedArrivalControl } from './arranged-arrival-control';
import type { RsvpInput } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { Spacing } from '@/constants/theme';
import type { RsvpSide } from '@/view-models/rsvp-side';

export type HandoffCandidate = { userId: string; displayName: string };

/**
 * The host's extra step on the way out.
 *
 * `choosing` is a prop rather than local state on purpose: the mobile test project runs
 * without a renderer — it calls components as plain functions and reads the returned
 * elements — so a `useState` here would put this whole control beyond the reach of its
 * own tests. The screen owns the flag.
 */
export type HostHandoff = {
  choosing: boolean;
  candidates: HandoffCandidate[];
  onStart: () => void;
  onCancel: () => void;
  /** Drops the host out *and* passes the ball in one call. Null auto-picks. */
  onHandOff: (nomineeId: string | null) => void;
};

export type RsvpSideChoice = {
  sides: readonly RsvpSide[];
  rsvp: RsvpInput['rsvp'];
  onChoose: (squadId: string) => void;
  onCancel: () => void;
};

export function RsvpControl({ value, disabled, onChange, host, sideChoice, kickoffAt, timeZone, arrangedArrivalAt }: {
  value: string | null;
  kickoffAt?: string;
  timeZone?: string;
  arrangedArrivalAt?: string | null;
  disabled: boolean;
  onChange: (input: RsvpInput) => void;
  host?: HostHandoff | null;
  sideChoice?: RsvpSideChoice | null;
}) {
  /**
   * **A sibling of the controls, never a replacement for them — merge-seat P2, 2026-10-17.**
   *
   * This returned early, so asking the side question unmounted the whole control: the three RSVP
   * buttons vanished behind the dialog and remounted on cancel. `AlertDialog` is a `Modal` and
   * draws over whatever is beneath it, so there was never anything to gain by removing the thing
   * it covers — only a flicker to pay for on every dismissal.
   */
  const sideDialog = sideChoice ? (
    <AlertDialog
      title="Which squad are you representing?"
      message={`You belong to both squads. Choose a side to send your answer: ${sideChoice.rsvp === 'in' ? "I'm in" : sideChoice.rsvp === 'conditional' ? 'In if it locks' : "I'm out"}. This choice is final for this match; you can change your RSVP later, but not your side.`}
      onDismiss={sideChoice.onCancel}
      actions={[
        ...sideChoice.sides.map(side => ({
          label: side.name,
          emphasis: 'preferred' as const,
          onPress: () => { if (!disabled) sideChoice.onChoose(side.id); },
        })),
        { label: 'Cancel', onPress: sideChoice.onCancel },
      ]}
    />
  ) : null;
  if (host?.choosing) {
    return (
      <View accessibilityLabel="Choose who takes over as host" style={styles.controls}>
        {host.candidates.length === 0 ? (
          <>
            <ThemedText themeColor="textSecondary">
              Nobody else is confirmed yet, so there is no one to take over. You can still drop
              out — the ball stays yours until someone else confirms.
            </ThemedText>
            <ActionButton
              label="Drop out anyway"
              accessibilityLabel="Drop out without handing over hosting"
              tone="warning"
              disabled={disabled}
              onPress={() => host.onHandOff(null)}
            />
            {/*
              **The way to stay in sits above the candidate list, and does not look like one —
              owner-reported twice, 2026-08-24.**

              It was last in the control, below every candidate, wearing `secondary` — the same
              grey as the name tiles it followed. So the one control that preserves the status quo
              was both the hardest to find and indistinguishable from the choices that end it.
              **That is the identical defect CV-101 fixed on the RSVP row**, reported at the same
              time, and left standing here because this early-return branch was never revisited.

              Three changes, one per half of the report: it moves **above** the list so it is
              reachable without scrolling past every name; it takes `primary`, because the owner's
              standing rule is that the stay/return control is the findable one; and it is **not a
              tile** — a pill only as wide as its label, so its silhouette differs from the stack
              of full-width rectangles before colour is even read.
            */}
            <View style={styles.escapeRow}>
              <ActionButton
                label="Never mind, I'm staying in"
                accessibilityLabel="Stay in the match and keep hosting"
                disabled={disabled}
                style={styles.escape}
                onPress={host.onCancel}
              />
            </View>
          </>
        ) : (
          <>
            <ThemedText themeColor="textSecondary">
              You are hosting, so someone has to hold the ball after you go.
            </ThemedText>
            <ActionButton
              label="Drop out, pass to the most reliable"
              accessibilityLabel="Drop out and hand hosting to the most reliable confirmed player"
              tone="warning"
              disabled={disabled}
              onPress={() => host.onHandOff(null)}
            />
            {/*
              **The way to stay in sits above the candidate list, and does not look like one —
              owner-reported twice, 2026-08-24.**

              It was last in the control, below every candidate, wearing `secondary` — the same
              grey as the name tiles it followed. So the one control that preserves the status quo
              was both the hardest to find and indistinguishable from the choices that end it.
              **That is the identical defect CV-101 fixed on the RSVP row**, reported at the same
              time, and left standing here because this early-return branch was never revisited.

              Three changes, one per half of the report: it moves **above** the list so it is
              reachable without scrolling past every name; it takes `primary`, because the owner's
              standing rule is that the stay/return control is the findable one; and it is **not a
              tile** — a pill only as wide as its label, so its silhouette differs from the stack
              of full-width rectangles before colour is even read.
            */}
            <View style={styles.escapeRow}>
              <ActionButton
                label="Never mind, I'm staying in"
                accessibilityLabel="Stay in the match and keep hosting"
                disabled={disabled}
                style={styles.escape}
                onPress={host.onCancel}
              />
            </View>
            <ThemedText type="label" themeColor="textSecondary">Or hand it to someone specific</ThemedText>
            {host.candidates.map((candidate) => (
              <ActionButton
                key={candidate.userId}
                label={candidate.displayName}
                accessibilityLabel={`Drop out and hand hosting to ${candidate.displayName}`}
                tone="secondary"
                disabled={disabled}
                onPress={() => host.onHandOff(candidate.userId)}
              />
            ))}
          </>
        )}
      </View>
    );
  }

  const options: Array<{ label: string; rsvp: RsvpInput['rsvp'] }> = [
    { label: "I'm in", rsvp: 'in' },
    { label: 'In if it locks', rsvp: 'conditional' },
    { label: "I'm out", rsvp: 'out' },
  ];

  // Colour and the explicit Selected marker must state the same thing. Giving green to the
  // re-join action while "I'm out" carried the marker made both options look selected.
  return (
    <>
      {sideDialog}
      <View accessibilityLabel={`Current RSVP: ${value ?? 'none'}`} style={styles.controls}>
      {options.map((option) => {
        const selected = value === option.rsvp;
        // A host's drop-out opens the successor step; every other tap is unchanged and
        // immediate. The step never blocks the drop — every path out of it still drops.
        const handOff = option.rsvp === 'out' && host != null;
        return (
          <ActionButton
            key={option.rsvp}
            label={selected ? `✓ ${option.label} · Selected` : option.label}
            accessibilityLabel={`${option.label}${selected ? ', selected' : ''}`}
            accessibilityState={{ selected, disabled }}
            tone={selected ? 'primary' : 'secondary'}
            disabled={disabled}
            onPress={() => (handOff ? host.onStart() : onChange({ rsvp: option.rsvp }))}
          />
        );
      })}
      </View>
      {kickoffAt && <ArrangedArrivalControl kickoffAt={kickoffAt} timeZone={timeZone ?? "America/Detroit"} arrangedArrivalAt={arrangedArrivalAt} disabled={disabled} onChange={onChange} />}
    </>
  );
}

const styles = StyleSheet.create({
  controls: { gap: Spacing.two },
  // Left-aligned and only as wide as its label, so it reads as a different kind of thing from the
  // full-width tiles below it rather than as the first of them.
  escapeRow: { flexDirection: 'row' },
  escape: { paddingHorizontal: Spacing.four, borderRadius: 999 },
});
