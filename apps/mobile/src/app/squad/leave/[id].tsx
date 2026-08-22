import type { LeaveSquadOutcome, Squad } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';

export default function LeaveSquadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useMatchApi();
  const theme = useTheme();
  const [squad, setSquad] = useState<Squad | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<LeaveSquadOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api.listMySquads().then(
      (squads) => setSquad(squads.find((candidate) => candidate.id === id) ?? null),
      () => setError('Could not load this squad.'),
    );
  }, [api, id]);

  const leave = useCallback(async () => {
    if (!id || !acknowledged || pending) return;
    setPending(true); setError(null);
    try {
      setOutcome(await api.leaveSquad(id));
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not leave this squad.');
    } finally { setPending(false); }
  }, [acknowledged, api, id, pending]);

  if (outcome) {
    const changes = [
      ...outcome.transferred.map((entry) => `${entry.slug} is now hosted by ${entry.newHostName}.`),
      ...outcome.cancelled.map((entry) => `${entry.slug} was cancelled.`),
    ];
    return (
      <Screen>
        <ThemedText type="caption" themeColor="primary">MEMBERSHIP UPDATED</ThemedText>
        <ThemedText type="title">You left {squad?.name ?? 'the squad'}</ThemedText>
        {changes.length === 0 ? (
          <ThemedText themeColor="textSecondary">Nothing you hosted needed to be moved.</ThemedText>
        ) : (
          <View style={styles.section}>
            <ThemedText themeColor="textSecondary">What happened to matches you hosted:</ThemedText>
            {changes.map((change) => <ThemedText key={change}>{change}</ThemedText>)}
          </View>
        )}
        <ActionButton label="Done" onPress={() => router.replace('/squads' as never)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ActionButton label="Back" tone="secondary" onPress={() => router.back()} />
      <ThemedText type="caption" themeColor="primary">SQUAD MEMBERSHIP</ThemedText>
      <ThemedText type="title">Leave {squad?.name ?? 'this squad'}?</ThemedText>

      {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}

      <View style={styles.section}>
        <Consequence
          heading="The squad leaves your app"
          detail="You will no longer see its private matches, members, or lineup tools. You can join it again later if it remains active."
        />
        <Consequence
          heading="Hosted matches need a new owner"
          detail="An eligible confirmed member will take over. If nobody can, an affected future match may be cancelled."
        />
        {squad?.isOwner && (
          <Consequence
            heading="Ownership will move"
            detail="The longest-standing remaining member becomes owner. If nobody remains, the squad is archived."
          />
        )}
      </View>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: acknowledged }}
        accessibilityLabel="I understand what leaving this squad changes"
        onPress={() => setAcknowledged((current) => !current)}
        style={[styles.acknowledge, { borderColor: acknowledged ? theme.primary : theme.border }]}>
        <ThemedText themeColor={acknowledged ? 'primary' : 'textSecondary'}>
          {acknowledged ? '✓  ' : '    '}I understand what leaving this squad changes.
        </ThemedText>
      </Pressable>

      <ActionButton
        label={pending ? 'Leaving…' : 'Leave this squad'}
        tone="warning"
        disabled={!acknowledged || pending || !squad}
        onPress={() => { void leave(); }}
      />
      <ActionButton label="Stay in squad" tone="secondary" disabled={pending} onPress={() => router.back()} />
    </Screen>
  );
}

function Consequence({ heading, detail }: { heading: string; detail: string }) {
  return (
    <View style={styles.consequence}>
      <ThemedText>{heading}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{detail}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  consequence: { gap: Spacing.half },
  acknowledge: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two },
});
