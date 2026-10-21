import type { MatchDetail, MatchSummary, Squad, SquadMember } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { PlayerRow } from '@/components/player/player-row';
import { SquadNextMatch } from '@/components/squad/squad-next-match';
import { SquadSelector } from '@/components/squad/squad-selector';
import { SquadRecordCard } from '@/components/squad/squad-record-card';
import { SquadWideContext } from '@/components/squad/squad-wide-context';
import { ThemedText } from '@/components/themed-text';
import { FirstVisitHint } from '@/components/ui/first-visit-hint';
import { ActionButton } from '@/components/ui/action-button';
import { Avatar } from '@/components/ui/avatar';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { CenteredLoadingScreen, LoadingBall } from '@/components/ui/loading-ball';
import { PullIndicator } from '@/components/ui/pull-indicator';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { Screen } from '@/components/ui/screen';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useBlockedIds } from '@/hooks/use-blocked-ids';
import { useMatchApi } from '@/hooks/use-match-api';
import { createRefreshTracker } from '@/hooks/use-match-refresh';
import { useTheme } from '@/hooks/use-theme';
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';
import type { ActionButtonIcon } from '@/components/ui/action-button';
import { readSelectedSquad, writeSelectedSquad } from '@/lib/selected-squad-store';
import { squadDetailIds, squadMatchSections } from '@/view-models/squad-details';
import { sortPlayers, squadSummary } from '@/view-models/player';
import { resolveSelectedSquad } from '@/view-models/selected-squad';
import { isSignedOut } from '@/view-models/sign-in';
import { filterSquadMembers } from '@/view-models/squad-member-search';
import { tabScreenState } from '@/view-models/tab-screen-state';

type SquadView = 'overview' | 'members';

const GEAR_GLYPH: ActionButtonIcon = { ios: 'gearshape', android: 'settings', web: 'settings' };

/**
 * One squad's home rather than a roster with a title.
 *
 * Overview answers what is happening next, who is here, and what just happened. Members keeps
 * the full reliability-ordered team sheet one tap away without turning every visit into a long
 * roster scroll. The formation itself deliberately lands in the next review pass; this pass
 * establishes the hierarchy and the truthful empty state it will replace.
 */
export default function SquadScreen() {
  const api = useMatchApi();
  const theme = useTheme();
  const wideWeb = useWideWebLayout();
  const { squadId: requestedSquadParam } = useLocalSearchParams<{ squadId?: string | string[] }>();
  const requestedSquadId = Array.isArray(requestedSquadParam) ? requestedSquadParam[0] ?? null : requestedSquadParam ?? null;
  /** CV-165. Blocked squad members stay listed; the mark is what explains why. */
  const blocked = useBlockedIds();
  const [members, setMembers] = useState<SquadMember[]>([]);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [mine, setMine] = useState<Squad[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [view, setView] = useState<SquadView>('overview');
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [, setRefreshing] = useState(false);
  /**
   * Whose members `members` holds; after a switch it lags `selectedId` until the new list lands.
   * Declared last so the positional screen-test seeds keep their order; null means not yet known.
   */
  const [membersFor, setMembersFor] = useState<string | null>(null);
  const [memberQuery, setMemberQuery] = useState('');
  const [pingingPlayerId, setPingingPlayerId] = useState<string | null>(null);
  const [pingedUntil, setPingedUntil] = useState<Record<string, number>>({});
  const [pingNotice, setPingNotice] = useState<string | null>(null);
  const [details, setDetails] = useState<ReadonlyMap<string, MatchDetail>>(new Map());
  const refreshTracker = useRef(createRefreshTracker());

  const load = useCallback(async () => {
    const token = refreshTracker.current.begin();
    setLoading(token.initial);
    setRefreshing(!token.initial);
    setError(null);
    setSignedOut(false);
    try {
      const squads = await api.listMySquads();
      const stored = await readSelectedSquad();
      // Both values, in that order, decided inside `resolveSelectedSquad` — see its docblock for
      // why this call site is not allowed to compose them itself any more.
      const selected = resolveSelectedSquad(squads, stored, selectedId, requestedSquadId);
      if (selected?.id === requestedSquadId && stored !== requestedSquadId) {
        await writeSelectedSquad(requestedSquadId);
      }
      // This work starts early so the roster does not wait for it, but it must remain observed if
      // the roster request fails first. `allSettled` cannot reject while this function is awaiting
      // members; the individual failure is rethrown once members have loaded and reaches the same
      // screen-level error handling below.
      const matchesLoading = Promise.allSettled([api.listMatches(), api.me()]);
      const loadedMembers = selected ? await api.listSquadMembers(selected.id) : [];
      if (refreshTracker.current.isCurrent(token)) {
        setMine(squads);
        setSelectedId(selected?.id ?? null);
        setMembers(loadedMembers);
        setMembersFor(selected?.id ?? null);
      }
      const [summariesResult, viewerResult] = await matchesLoading;
      if (summariesResult.status === 'rejected') throw summariesResult.reason;
      if (viewerResult.status === 'rejected') throw viewerResult.reason;
      const summaries = summariesResult.value;
      const viewer = viewerResult.value;
      if (!refreshTracker.current.isCurrent(token)) return;
      const loadedDetails = await Promise.all(squadDetailIds(summaries, selected?.id ?? null).map(id => api.getMatch(id)));
      if (!refreshTracker.current.markLoaded(token)) return;
      setViewerId(viewer.id);
      setMatches(summaries);
      setDetails(new Map(loadedDetails.map(detail => [detail.id, detail])));
    } catch (cause) {
      if (!refreshTracker.current.isCurrent(token)) return;
      if (isSignedOut(cause)) {
        setSignedOut(true);
      } else {
        setError(cause instanceof ApiClientError ? cause.message : 'Could not load the squad.');
      }
    } finally {
      if (refreshTracker.current.isCurrent(token)) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [api, requestedSquadId, selectedId]);

  const choose = useCallback(async (squadId: string) => {
    // **Persist before adopting.** `load` re-runs on `selectedId` and now treats the store as the
    // authority, so setting the state first would send it to read a store that still held the
    // previous squad — and it would resolve straight back to it.
    await writeSelectedSquad(squadId);
    // The route request is an instruction for opening the tab, not a permanent lock. Once the
    // viewer chooses here, remove it so later refreshes keep that new explicit choice.
    if (requestedSquadId !== null) router.setParams({ squadId: undefined });
    setShowAllUpcoming(false);
    setShowAllRecent(false);
    setMemberQuery('');
    setPingedUntil({});
    setPingNotice(null);
    setSelectedId(squadId);
  }, [requestedSquadId]);

  const pull = usePullToRefresh(load);

  useFocusEffect(useCallback(() => {
    void load();
    return () => refreshTracker.current.invalidate();
  }, [load]));

  const selected = mine.find((squad) => squad.id === selectedId) ?? null;
  // The previous squad's roster is never drawn under the new squad's name.
  const switching = selected !== null && membersFor !== null && membersFor !== selected.id;
  const players = switching ? [] : members.map((member) => member.player);
  const roles = new Map(members.map((member) => [member.player.id, member.role]));
  const { next, upcoming, recent } = squadMatchSections(matches, selectedId);
  const nextDetail = next ? details.get(next.id) : undefined;
  const roster = sortPlayers(players);
  // PlayerRow currently shows the display name but not the social handle. Searching a hidden handle
  // would leave a row on screen that does not explain its match; enable the option when that row
  // visibly gains the handle.
  const filteredRoster = filterSquadMembers(roster, memberQuery);
  const memberPreview = roster.slice(0, 5);
  const reliableCount = players.filter((player) => player.badge === 'always').length;
  // The squad's size, from the membership query — the roster above is privacy-filtered, so its
  // length is who you can see, not how many are in the squad. See `squadSummary`.
  const memberCount = selected?.memberCount ?? players.length;
  const state = tabScreenState({ loading, signedOut, hasError: error !== null });

  const pingPlayer = useCallback(async (player: SquadMember['player']) => {
    if (!next || !selected) return;
    setPingingPlayerId(player.id);
    setPingNotice(null);
    try {
      const result = await api.pingSquadMember(next.id, { squadId: selected.id, userId: player.id });
      const until = new Date(result.nextAvailableAt).getTime();
      setPingedUntil((current) => ({ ...current, [player.id]: until }));
      setPingNotice(`${player.displayName} was pinged about ${next.title ?? next.venue.name}.`);
      const delay = Math.max(0, until - Date.now());
      setTimeout(() => {
        setPingedUntil((current) => {
          if (current[player.id] !== until) return current;
          const updated = { ...current };
          delete updated[player.id];
          return updated;
        });
      }, delay);
    } catch (cause) {
      setPingNotice(cause instanceof ApiClientError ? cause.message : `Could not ping ${player.displayName}.`);
    } finally {
      setPingingPlayerId(null);
    }
  }, [api, next, selected]);

  const viewTabs = state === 'ready' && selected ? (
    <SquadViewTabs view={view} onChange={setView} compact={!wideWeb} />
  ) : undefined;

  if (state === 'loading') {
    return <CenteredLoadingScreen label="Loading squad…" />;
  }

  return (
    <Screen
      scrollResetKey={`${selectedId ?? 'none'}:${view}`}
      scrollProps={pull.scrollProps}
      scrollRef={pull.scrollRef}
      leadingControl={!wideWeb ? viewTabs : undefined}
      wideLayout
      wideContext={state === 'ready' && selected ? (
        <SquadWideContext
          squad={selected}
          next={next}
          memberCount={memberCount}
          reliableCount={reliableCount}
        />
      ) : undefined}>
      <PullIndicator stage={pull.stage} />
      <View style={styles.eyebrowRow}>
        <ThemedText type="caption" themeColor="primary">SQUAD</ThemedText>
        {/*
          **Two actions, each doing one thing — owner 2026-09-25.** The header had Invite, Find and
          Manage, and Invite and Manage opened the same screen. Invite (CV-128's reason stands: the
          act that grows a squad should not be filed under administration) now has its own screen;
          Manage is settings, so it is a gear; Find moved onto the squad card below as "Join or
          start", where somebody looks when they are thinking about which squad. With no squad
          there is nothing to invite to or manage, so neither is offered.
        */}
        {selected && !wideWeb && (
          <View style={styles.eyebrowActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Invite a player to this squad"
              onPress={() => router.push('/squad/invite' as never)}
              style={({ pressed }) => [styles.manage, { borderColor: theme.primary }, pressed && styles.pressed]}>
              <ThemedText type="smallBold" themeColor="primary">Invite</ThemedText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Manage this squad"
              hitSlop={4}
              onPress={() => router.push('/squad/manage' as never)}
              style={({ pressed }) => [styles.gear, { borderColor: theme.border }, pressed && styles.pressed]}>
              <SymbolView name={GEAR_GLYPH} size={18} weight="semibold" tintColor={theme.text} />
            </Pressable>
          </View>
        )}
      </View>

      {/*
        **Always shown once there is a squad — owner 2026-09-25.** CV-79 hid it at one squad because a
        switcher with a single choice reads as broken. It no longer is one: `joinOrStart` makes the card
        lead to joining or starting another squad, so it always does something.
      */}
      {selected && (
        <SquadSelector
          squads={mine}
          selectedId={selected.id}
          onSelect={(squadId) => { void choose(squadId); }}
          joinOrStart
        />
      )}

      {state === 'ready' && selected && <FirstVisitHint id="squad" />}

      {state === 'ready' && selected && (
        <View style={styles.callBallAction}>
          <ActionButton
            label="Call a match"
            accessibilityLabel={`Call a match for ${selected.name}`}
            disabled={selected.isArchived}
            onPress={() => router.push(`/create?squadId=${encodeURIComponent(selected.id)}` as never)}
          />
          {!selected.isArchived && <ActionButton label="Pitches" tone="secondary"
            accessibilityLabel={`Manage pitches for ${selected.name}`}
            onPress={() => router.push(`/squad/pitches?squadId=${encodeURIComponent(selected.id)}` as never)} />}
          {selected.isArchived && (
            <ThemedText type="small" themeColor="textSecondary">
              Archived squads cannot call new balls.
            </ThemedText>
          )}
        </View>
      )}

      {wideWeb && viewTabs}

      {state === 'ready' && selected && (
        <InlineAction
          label="Report this squad"
          tone="warning"
          onPress={() => router.push({
            pathname: '/report',
            params: { targetType: 'squad', targetId: selected.id, label: selected.name },
          } as never)}
        />
      )}

      {state === 'signed-out' && (
        <>
          <ThemedText themeColor="textSecondary">
            Sign in to see your squad, its matches, and its members.
          </ThemedText>
          <ActionButton label="Sign in" onPress={() => router.push('/sign-in')} />
        </>
      )}

      {state === 'error' && error && (
        <>
          <ThemedText themeColor="warning">{error}</ThemedText>
          <ActionButton label="Try again" onPress={load} />
        </>
      )}

      {state === 'ready' && !selected && (
        <>
          <ThemedText themeColor="textSecondary">
            Join or start a squad to build your team home.
          </ThemedText>
          <ActionButton label="Join or start a squad" onPress={() => router.push('/squads' as never)} />
        </>
      )}

      {state === 'ready' && selected && view === 'overview' && (
        <>
          {!wideWeb && (
            <>
              <SectionHeading title="Next match" />
              {nextDetail ? (
                <SquadNextMatch match={nextDetail} viewerId={viewerId} onPress={() => openMatch(nextDetail.id)} />
              ) : next ? (
                <LoadingBall label="Loading next match…" />
              ) : (
                <EmptyPanel copy="No upcoming matches for this squad." />
              )}
              {selected.resultRecord && <SquadRecordCard record={selected.resultRecord} />}
            </>
          )}

          <SectionHeading title="Upcoming" />
          {upcoming.length > 0 ? (
            <View style={styles.list}>
              {(showAllUpcoming ? upcoming : upcoming.slice(0, 3)).map((match) => (
                <MatchRowCompact key={match.id} match={match} onPress={() => openMatch(match.id)} />
              ))}
              {upcoming.length > 3 && (
                <InlineAction
                  label={showAllUpcoming ? 'Show fewer' : `Show all ${upcoming.length}`}
                  onPress={() => setShowAllUpcoming((shown) => !shown)}
                />
              )}
            </View>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">Nothing else scheduled.</ThemedText>
          )}

          {wideWeb && selected.resultRecord && <SquadRecordCard record={selected.resultRecord} />}

          <SectionHeading title="Squad members" action={`View all ${memberCount}`} onAction={() => setView('members')} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View squad members"
            onPress={() => setView('members')}
            style={({ pressed }) => [
              styles.memberPreview,
              { borderColor: theme.border, backgroundColor: theme.backgroundElement },
              pressed && styles.pressed,
            ]}>
            <View style={styles.avatarRow}>
              {memberPreview.map((player) => (
                <Avatar
                  key={player.id}
                  displayName={player.displayName}
                  avatarUrl={player.avatarUrl}
                  size="md"
                  nameIsVisible={false}
                />
              ))}
              {memberCount > memberPreview.length && (
                <View style={[styles.remainingMembers, { borderColor: theme.border, backgroundColor: theme.backgroundSelected }]}>
                  <ThemedText type="smallBold" themeColor="textSecondary">+{memberCount - memberPreview.length}</ThemedText>
                </View>
              )}
            </View>
            <View style={styles.memberCopy}>
              <ThemedText>{memberCount} {memberCount === 1 ? 'member' : 'members'} in this squad</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {memberCount === 0
                  ? 'Nobody has joined yet.'
                  : reliableCount > 0
                    ? `${reliableCount} ${reliableCount === 1 ? 'player always shows' : 'players always show'}. Open the roster for positions and ratings.`
                    : 'Open the roster for positions and ratings.'}
              </ThemedText>
            </View>
          </Pressable>

          <SectionHeading title="Recent matches" />
          {recent.length > 0 ? (
            <View style={styles.list}>
              {(showAllRecent ? recent : recent.slice(0, 3)).map((match) => (
                <MatchRowCompact key={match.id} match={match} onPress={() => openMatch(match.id)} />
              ))}
              {recent.length > 3 && (
                <InlineAction
                  label={showAllRecent ? 'Show fewer' : `Show all ${recent.length}`}
                  onPress={() => setShowAllRecent((shown) => !shown)}
                />
              )}
            </View>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">Played matches will collect here.</ThemedText>
          )}
        </>
      )}

      {state === 'ready' && selected && view === 'members' && (
        <>
          <View style={styles.memberHeading}>
            <View style={styles.memberCopy}>
              <ThemedText type="section">Squad members</ThemedText>
              {!switching && <ThemedText themeColor="textSecondary">{squadSummary(players, memberCount)}</ThemedText>}
            </View>
          </View>
          {pingNotice && <ThemedText type="small" themeColor="textSecondary">{pingNotice}</ThemedText>}
          {!switching && roster.length > 0 && (
            <View style={styles.memberSearchRow}>
              <TextInput
                accessibilityLabel="Search squad members"
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                value={memberQuery}
                onChangeText={setMemberQuery}
                returnKeyType="search"
                placeholder="Search members"
                placeholderTextColor={theme.textSecondary}
                style={[styles.memberSearchField, {
                  color: theme.text,
                  borderColor: theme.border,
                  backgroundColor: theme.backgroundElement,
                }]}
              />
              {memberQuery.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear member search"
                  onPress={() => setMemberQuery('')}
                  style={({ pressed }) => [
                    styles.clearSearch,
                    { borderColor: theme.border },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText type="smallBold" themeColor="primary">Clear</ThemedText>
                </Pressable>
              )}
            </View>
          )}
          {switching ? (
            <LoadingBall label="Loading members…" />
          ) : roster.length === 0 ? (
            <EmptyPanel copy="Nobody has joined yet. Call a match and the squad builds itself." />
          ) : filteredRoster.length === 0 ? (
            <EmptyPanel copy={`No members match “${memberQuery.trim()}”.`} />
          ) : (
            <View style={styles.list}>
              {filteredRoster.map((player) => {
                const hasAnswered = nextDetail?.players.some((entry) => entry.userId === player.id) ?? false;
                const canPing = nextDetail?.viewer.canPingSquadMember === true &&
                  nextDetail.viewer.remindSquadId === selected.id && player.id !== viewerId &&
                  !hasAnswered && !blocked.ids.has(player.id);
                return (
                  <PlayerRow
                    key={player.id}
                    player={player}
                    squadRole={roles.get(player.id)}
                    blocked={blocked.ids.has(player.id)}
                    onPing={canPing ? () => { void pingPlayer(player); } : undefined}
                    pinging={pingingPlayerId === player.id}
                    pingDisabled={(pingedUntil[player.id] ?? 0) > Date.now()}
                  />
                );
              })}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

function openMatch(matchId: string) {
  router.push(`/match/${matchId}` as never);
}

function SquadViewTabs({ view, onChange, compact }: {
  view: SquadView;
  onChange: (view: SquadView) => void;
  compact: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.tabs, compact && styles.compactTabs, { backgroundColor: theme.backgroundElement }]}>
      <SquadTab label="Overview" selected={view === 'overview'} onPress={() => onChange('overview')} />
      <SquadTab label="Members" selected={view === 'members'} onPress={() => onChange('members')} />
    </View>
  );
}

function SquadTab({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.tab, selected && { backgroundColor: theme.backgroundSelected }]}>
      <ThemedText type="smallBold" themeColor={selected ? 'primary' : 'textSecondary'}>{label}</ThemedText>
    </Pressable>
  );
}

function SectionHeading({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeading}>
      <ThemedText type="section">{title}</ThemedText>
      {action && onAction && <InlineAction label={action} onPress={onAction} />}
    </View>
  );
}

/**
 * **`tone` exists for one caller and the reason is the tone vocabulary, not taste.** Green means
 * live/action; amber means risk. Reporting is neither routine nor encouraged — it is the control
 * you reach for when something is wrong — and it was rendering in the same green as "Show all".
 *
 * `ActionButton`'s "Report player" on the player screen was already `warning`. **The same act
 * against a squad answered differently**, which is how a reader learns the colours mean nothing.
 * Owner asked for it 2026-08-25; the inconsistency is the argument.
 *
 * Default stays `primary` because the other two callers — Show all, Show fewer — really are
 * ordinary navigation.
 */
function InlineAction({ label, onPress, tone = 'primary' }: {
  label: string;
  onPress: () => void;
  tone?: 'primary' | 'warning';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.inlineAction, pressed && styles.pressed]}>
      <ThemedText type="smallBold" themeColor={tone}>{label}</ThemedText>
    </Pressable>
  );
}

function EmptyPanel({ copy }: { copy: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.emptyPanel, { borderColor: theme.border }]}>
      <ThemedText type="small" themeColor="textSecondary">{copy}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrowActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  manage: {
    minHeight: MinTouchTarget,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.compact,
  },
  // A circle the size of the Invite pill's height, so the pair reads as one row of controls.
  gear: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
  },
  tabs: { flexDirection: 'row', borderRadius: Radius.md, padding: Spacing.half },
  compactTabs: { width: 190 },
  callBallAction: { gap: Spacing.one },
  tab: { minHeight: MinTouchTarget, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.sm },
  inlineAction: { minHeight: MinTouchTarget, justifyContent: 'center' },
  sectionHeading: {
    marginTop: Spacing.one,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  list: { gap: Spacing.one },
  memberPreview: {
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },
  avatarRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  remainingMembers: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 20 },
  memberCopy: { flex: 1, minWidth: 0, gap: Spacing.half },
  memberHeading: { flexDirection: 'row', alignItems: 'center' },
  memberSearchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  memberSearchField: {
    minHeight: MinTouchTarget,
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.compact,
  },
  clearSearch: {
    minHeight: MinTouchTarget,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.compact,
  },
  emptyPanel: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three },
  pressed: { opacity: 0.72 },
});
