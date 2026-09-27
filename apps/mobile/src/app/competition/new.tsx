import type { CompetitionFormat, SquadSearchResult } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Field } from '@/components/create/form-field';
import { FORMAT_ICONS, FormatCard, KnockoutArt, LeagueArt } from '@/components/organiser/format-card';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { createCompetitionProblem, formatName, squadLimits } from '@/view-models/competitions';

/**
 * **New competition — owner, 2026-09-26: "tournament, league and just a basic match".**
 *
 * Two short steps. First the format, drawn (a single match goes to Arrange, which already makes one).
 * Then a name and the squads — searched by name, the same way Arrange finds sides, with the
 * suggestions an empty search already offers. Create invites every squad; each captain accepts from
 * their own app, and the competition screen shows who has.
 *
 * **Nothing is scheduled here.** Pairings depend on who accepts, so the first round is scheduled from
 * the competition screen once every squad has answered.
 */
export default function NewCompetitionScreen() {
  const api = useMatchApi();
  const theme = useTheme();
  const [format, setFormat] = useState<CompetitionFormat | null>(null);
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SquadSearchResult[]>([]);
  const [selected, setSelected] = useState<SquadSearchResult[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!format) return;
    let active = true;
    const term = query.trim();
    const request = term.length >= 2 ? api.searchSquads(term) : api.popularSquads(12);
    request.then((found) => { if (active) setResults(found); }, () => { if (active) setResults([]); });
    return () => { active = false; };
  }, [api, format, query]);

  const fieldStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }];

  if (!format) {
    return (
      <Screen pinnedHeader={<BackButton />}>
        <ThemedText type="caption" themeColor="primary">NEW COMPETITION · 1 OF 2</ThemedText>
        <ThemedText type="section" accessibilityRole="header">What are you running?</ThemedText>
        <FormatCard
          title="League"
          icon={FORMAT_ICONS.league}
          body="Everyone plays everyone. A win is 3 points, a draw 1."
          art={<LeagueArt />}
          onPress={() => setFormat('league')}
        />
        <FormatCard
          title="Knockout"
          icon={FORMAT_ICONS.knockout}
          body="Win and go through. A drawn tie needs a winner, and you record it."
          art={<KnockoutArt />}
          onPress={() => setFormat('knockout')}
        />
        <FormatCard
          title="Single match"
          icon={FORMAT_ICONS.single}
          body="One fixture, one result."
          onPress={() => router.replace('/arrange' as never)}
        />
      </Screen>
    );
  }

  const { minimum, maximum } = squadLimits(format);
  const problem = createCompetitionProblem(name, format, selected.length);
  const selectedIds = new Set(selected.map((squad) => squad.id));
  const offered = results.filter((squad) => !selectedIds.has(squad.id));

  async function create() {
    if (!format || problem || pending || !api.createCompetition) return;
    setPending(true);
    setError(null);
    try {
      const detail = await api.createCompetition({ name: name.trim(), format, squadIds: selected.map((squad) => squad.id) });
      router.replace(`/competition/${detail.competition.id}` as never);
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'That didn’t save. Check your connection and try again.');
      setPending(false);
    }
  }

  return (
    <Screen pinnedHeader={<BackButton onPress={() => setFormat(null)} accessibilityLabel="Back to formats" />}>
      <ThemedText type="caption" themeColor="primary">NEW {formatName(format).toUpperCase()} · 2 OF 2</ThemedText>
      <ThemedText type="section" accessibilityRole="header">Name it and add squads</ThemedText>

      <Field label="Name">
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={format === 'league' ? 'Autumn League' : 'Campus Cup'}
          placeholderTextColor={theme.textSecondary}
          maxLength={60}
          editable={!pending}
          accessibilityLabel="Competition name"
          style={fieldStyle}
        />
      </Field>

      <View style={styles.block}>
        <ThemedText type="label" themeColor="textSecondary">
          SQUADS · {selected.length} ADDED · {minimum}–{maximum}
        </ThemedText>
        {selected.map((squad) => (
          <SquadRow key={squad.id} squad={squad} action="Remove" disabled={pending}
            onPress={() => setSelected((current) => current.filter((candidate) => candidate.id !== squad.id))} />
        ))}
      </View>

      <Field label="Find a squad">
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search by name"
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          editable={!pending && selected.length < maximum}
          accessibilityLabel="Search squads"
          style={fieldStyle}
        />
      </Field>
      <View style={styles.block}>
        {query.trim().length < 2 && offered.length > 0 && (
          <ThemedText type="small" themeColor="textSecondary">Popular squads — search to find any other.</ThemedText>
        )}
        {offered.slice(0, 8).map((squad) => (
          <SquadRow key={squad.id} squad={squad} action="Add" disabled={pending || selected.length >= maximum}
            onPress={() => setSelected((current) => [...current, squad])} />
        ))}
        {offered.length === 0 && query.trim().length >= 2 && (
          <ThemedText type="small" themeColor="textSecondary">No squads match “{query.trim()}”.</ThemedText>
        )}
      </View>

      {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}
      {problem && <ThemedText type="small" themeColor="textSecondary">{problem}</ThemedText>}
      <ActionButton
        label={pending
          ? 'Creating…'
          : selected.length === 0 ? 'Create and invite squads' : `Create and invite ${selected.length} squad${selected.length === 1 ? '' : 's'}`}
        disabled={problem !== null || pending}
        onPress={() => { void create(); }}
      />
      <ThemedText type="small" themeColor="textSecondary">
        Each squad’s captain gets an invitation. You schedule the first round once they’ve all answered.
      </ThemedText>
    </Screen>
  );
}

function SquadRow({
  squad,
  action,
  disabled,
  onPress,
}: {
  squad: SquadSearchResult;
  action: 'Add' | 'Remove';
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${action} ${squad.name}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: action === 'Remove' ? theme.backgroundSelected : theme.backgroundElement,
          borderColor: action === 'Remove' ? theme.primary : theme.border,
        },
        (pressed || disabled) && styles.dim,
      ]}>
      <View style={styles.rowCopy}>
        <ThemedText type="smallBold" numberOfLines={1}>{squad.name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{squad.memberCount} members</ThemedText>
      </View>
      <ThemedText type="smallBold" themeColor={action === 'Add' ? 'primary' : 'textSecondary'}>
        {action === 'Add' ? '+ Add' : 'Remove'}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.three, fontSize: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    minHeight: 56,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  rowCopy: { flex: 1, gap: Spacing.half },
  dim: { opacity: 0.7 },
});
