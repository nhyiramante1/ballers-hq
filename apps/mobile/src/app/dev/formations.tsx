import type { Position, Team } from '@campus-ball/shared';
import type { MatchPlayer } from '@campus-ball/shared/contract';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormationPitch, formationDensity } from '@/components/lineup/formation-pitch';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Screen } from '@/components/ui/screen';

type Formation = Record<Position, number>;

const scenarios = [
  { key: 'four', label: '4v4', title: 'Roomy 4v4', note: 'One player on each line.', formation: { gk: 1, def: 1, mid: 1, fwd: 1 } },
  { key: 'eleven', label: '11v11', title: 'Compact 11v11 · 4–3–3', note: 'Dense markers keep four-player lines readable.', formation: { gk: 1, def: 4, mid: 3, fwd: 3 } },
  { key: 'def-three', label: '3 DEF', title: 'Three-player defence', note: 'The back line opens widest behind a narrower midfield.', formation: { gk: 1, def: 3, mid: 1, fwd: 2 } },
  { key: 'mid-three', label: '3 MID', title: 'Three-player midfield', note: 'The midfield stays tighter than defence and attack.', formation: { gk: 1, def: 2, mid: 3, fwd: 1 } },
  { key: 'fwd-three', label: '3 FWD', title: 'Three-player attack', note: 'The front line uses more width than midfield.', formation: { gk: 1, def: 2, mid: 1, fwd: 3 } },
  { key: 'fwd-four', label: '4 FWD', title: 'Four-player attack', note: 'Four forwards expand without touching the pitch edges.', formation: { gk: 1, def: 2, mid: 2, fwd: 4 } },
] as const satisfies ReadonlyArray<{ key: string; label: string; title: string; note: string; formation: Formation }>;

const names = ['Ari Mensah', 'Kojo Asare', 'Nana Boateng', 'Kofi Owusu', 'Yaw Appiah', 'Eli Parker', 'Noah Reyes', 'Theo Brandt', 'Caleb Nwosu', 'Owen Delgado', 'Riley Chen'];
const positionOrder: Position[] = ['gk', 'def', 'mid', 'fwd'];

function playersFor(formation: Formation): MatchPlayer[] {
  const perTeam = positionOrder.reduce((total, position) => total + formation[position], 0);
  return (['b', 'a'] as Team[]).flatMap((team, teamIndex) => {
    let ordinalIndex = 0;
    return positionOrder.flatMap((position) => Array.from({ length: formation[position] }, (_, index) => {
      const sequence = teamIndex * perTeam + ordinalIndex++;
      return {
        id: `30000000-0000-4000-8000-${String(sequence + 1).padStart(12, '0')}`,
        userId: `40000000-0000-4000-8000-${String(sequence + 1).padStart(12, '0')}`,
        displayName: names[sequence % names.length] ?? `Player ${sequence + 1}`,
        avatarUrl: null,
        rsvp: 'in',
        rsvpAt: '2026-08-21T18:00:00.000Z',
        source: 'app',
        isVerified: true,
        checkedInAt: null,
        attendance: 'unknown',
        team,
        lineupSlot: { position, ordinal: index + 1 },
        badge: 'new',
        rating: 80 + (sequence % 9),
        jerseyNo: sequence + 1,
      } satisfies MatchPlayer;
    }));
  });
}

export default function FormationPreviewScreen() {
  const theme = useTheme();
  const [selectedKey, setSelectedKey] = useState<(typeof scenarios)[number]['key']>('eleven');
  const scenario = scenarios.find((candidate) => candidate.key === selectedKey) ?? scenarios[0];
  const players = playersFor(scenario.formation);
  const density = formationDensity(players.length);

  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">DEV / FORMATION LAB</ThemedText>
      <ThemedText type="title">Formation scale</ThemedText>
      <ThemedText themeColor="textSecondary">Compare real renderer behaviour at one phone width.</ThemedText>

      <View style={styles.options}>
        {scenarios.map((candidate) => {
          const selected = candidate.key === scenario.key;
          return (
            <Pressable
              key={candidate.key}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setSelectedKey(candidate.key)}
              style={({ pressed }) => [
                styles.option,
                { borderColor: selected ? theme.primary : theme.border, backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="label" style={selected ? { color: theme.primary } : undefined}>{candidate.label}</ThemedText>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.summary}>
        <View style={styles.summaryCopy}>
          <ThemedText type="section">{scenario.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">{scenario.note}</ThemedText>
        </View>
        <View style={[styles.density, { borderColor: theme.border }]}>
          <ThemedText type="caption" themeColor="textSecondary">{density}</ThemedText>
        </View>
      </View>

      <FormationPitch players={players} viewerId={players[0]?.userId ?? null} generated />
    </Screen>
  );
}

const styles = StyleSheet.create({
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  option: { minHeight: 40, justifyContent: 'center', borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.three },
  pressed: { opacity: 0.8 },
  summary: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.two },
  summaryCopy: { flex: 1, gap: Spacing.one },
  density: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
});
