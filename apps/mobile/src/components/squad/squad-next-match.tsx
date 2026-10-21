import { LOCALE } from '@campus-ball/shared/config';
import type { MatchCounts, MatchDetail, RsvpInput } from '@campus-ball/shared/contract';
import { acceptsMatchActions } from '@campus-ball/shared/match-rules';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';

import { OneSidePitch } from '@/components/lineup/one-side-pitch';
import { FormationPitch } from '@/components/lineup/formation-pitch';
import { MatchupStrip } from '@/components/match/matchup-strip';
import { ThemedText } from '@/components/themed-text';
import { SquadCrestMark } from '@/components/squad/squad-crest';
import { ActionButton } from '@/components/ui/action-button';
import { kickoffLabel } from '@/components/ui/match-card';
import { RsvpBadge } from '@/components/ui/rsvp-badge';
import { StatusPill } from '@/components/ui/status-pill';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { usePitchStyle } from '@/hooks/use-pitch-style';
import { invitationSide } from '@/view-models/invitation-banner';
import { lineupView, ownSidePlayers, viewedSquadId } from '@/view-models/lineup-view';
import { matchTitle } from '@/view-models/match-title';
import { lineupGraceNotice } from '@/view-models/live-match';
import { mapsUrl } from '@/view-models/venues';
import { homeMatchUsesColumns } from '@/view-models/web-wide-layout';
import { HomeMatchTimeline } from '@/components/home/home-match-timeline';
import { VenueChangeNotice } from '@/components/match/venue-change-notice';

export function SquadNextMatch({
  match,
  viewerId,
  onPress,
  onRsvpChange,
  wideHome = false,
  showTimeline = false,
}: {
  match: MatchDetail;
  viewerId: string | null;
  onPress: () => void;
  onRsvpChange?: (input: RsvpInput) => void;
  /** Home alone opts into the wide side-by-side card; Squad and every phone keep the current stack. */
  wideHome?: boolean;
  showTimeline?: boolean;
}) {
  const theme = useTheme();
  const generated = match.lineup.generatedAt !== null;
  const [now, setNow] = useState(() => new Date());
  const [cardWidth, setCardWidth] = useState(0);
  const sideBySide = homeMatchUsesColumns(cardWidth);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const graceNotice = lineupGraceNotice(match, now);
  const openLabel = `Open ${matchTitle(match)} match at ${match.venue.name}`;
  const trailingNotices = (
    <>
      <VenueChangeNotice match={match} now={now} />
      {generated && match.lineup.isStale && (
        <ThemedText type="small" themeColor="warning">Lineup needs refreshing after a roster change.</ThemedText>
      )}
      {graceNotice && <ThemedText type="small" themeColor="textSecondary">{graceNotice}</ThemedText>}
    </>
  );

  if (wideHome) {
    return (
      <View onLayout={event => setCardWidth(event.nativeEvent.layout.width)} style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <View testID="home-match-layout" style={[styles.wideRow, !sideBySide && styles.stackedRow]}>
          <View style={[styles.wideDetails, !sideBySide && styles.stackedDetails]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={openLabel}
              onPress={onPress}
              style={({ pressed }) => pressed && styles.pressed}>
              <View style={styles.wideSummary}>
                <MatchHeading match={match} viewerId={viewerId} hideSchedule />
              </View>
            </Pressable>
            <HomeMatchBrief match={match} now={now} onOpenMatch={onPress} onRsvpChange={onRsvpChange} />
            <HomeMatchTimeline match={match} now={now} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={openLabel}
            onPress={onPress}
            style={({ pressed }) => [styles.widePitchTap, !sideBySide && styles.stackedPitchTap, pressed && styles.pressed]}>
            <MatchPitch match={match} viewerId={viewerId} generated={generated} wide />
          </Pressable>
        </View>
        {trailingNotices}
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={openLabel} onPress={onPress}
        style={({ pressed }) => [styles.phoneMatchTap, pressed && styles.pressed]}>
        <MatchHeading match={match} viewerId={viewerId} />
        <FormationTurnout counts={match.counts} minPlayers={match.minPlayers} filling={match.status === 'filling'} />
        <MatchPitch match={match} viewerId={viewerId} generated={generated} />
      </Pressable>
      {showTimeline && <HomeMatchTimeline match={match} now={now} />}
      {trailingNotices}
    </View>
  );
}

function MatchHeading({
  match,
  viewerId,
  hideSchedule = false,
}: {
  match: MatchDetail;
  viewerId: string | null;
  hideSchedule?: boolean;
}) {
  return (
    <>
      <View style={styles.topLine}>
        <StatusPill status={match.status} />
        <RsvpBadge match={match} />
      </View>
      <View style={styles.heading}>
        {/*
          **Which squad this match belongs to — owner 2026-08-25.** Home is a combined feed across
          every squad the viewer is in, so the biggest card on the screen was the one card that did
          not say whose match it was. `squadRefSchema` exists for precisely this and says so.

          An eyebrow above the venue, in the same caption/primary form the rest of the app uses for
          "who or what is this" — so it labels the card without competing with the pitch name,
          which is still the thing a reader scans for.
        */}
        {/*
          **The crest rides with the squad name, on this card only — owner 2026-08-26.** Not on the
          compact rows: those are a scannable list where a second graphic per line competes with
          the venue, and the squad name already disambiguates them. This is the one card big enough
          for a squad to have a face on it.

          Small and beside the label rather than above it, so a squad with no crest loses nothing —
          `SquadCrestMark` renders initials, and the row keeps its shape either way.
        */}
        {/*
          **A squad match is titled by who is playing — owner, 2026-09-13 and again 2026-09-15.** The
          hero is the biggest card on the screen and it still read "Phi Chi Field" for Riverside FC vs
          Knollcrest United. Squad matches and off-app opponents get the matchup strip, the venue drops
          to the line below; an in-squad ball keeps the venue as its title.
        */}
        {match.awaySquad || match.opponentName ? (
          <>
            <MatchupStrip
              home={match.squad}
              away={match.awaySquad ?? null}
              opponentName={match.opponentName}
              viewerSide={match.awaySquad ? invitationSide(match, viewerId) : 'home'}
            />
            {!hideSchedule && (
              <ThemedText themeColor="textSecondary">
                {`${match.venue.name} · ${kickoffLabel(match.kickoffAt, match.squad.timezone)}`}
              </ThemedText>
            )}
          </>
        ) : (
          <>
            <View style={styles.squadLine}>
              <SquadCrestMark name={match.squad.name} crest={match.squad.crest} size={22} />
              <ThemedText type="caption" themeColor="primary" numberOfLines={1} style={styles.squadName}>
                {match.squad.name.toUpperCase()}
              </ThemedText>
            </View>
            {!hideSchedule && <ThemedText type="section">{match.venue.name}</ThemedText>}
            {!hideSchedule && <ThemedText themeColor="textSecondary">{kickoffLabel(match.kickoffAt, match.squad.timezone)}</ThemedText>}
          </>
        )}
      </View>
    </>
  );
}

function MatchPitch({
  match,
  viewerId,
  generated,
  wide = false,
}: {
  match: MatchDetail;
  viewerId: string | null;
  generated: boolean;
  wide?: boolean;
}) {
  const [pitchStyle] = usePitchStyle();
  const flatPitch = lineupView(match, viewerId) !== 'own-side-only' || pitchStyle === 'flat';
  return (
    <View style={wide ? (flatPitch ? styles.widePitchFlat : styles.widePitch) : undefined}>
      {lineupView(match, viewerId) === 'own-side-only' ? (
        // Follows the angled/flat choice made on the match screen; no control nested in this card.
        <OneSidePitch
          showToggle={false}
          players={ownSidePlayers(match, viewerId)}
          opponentName={match.awaySquad == null ? match.opponentName ?? null : null}
          squadName={viewedSquadId(match, viewerId) === match.squad.id ? match.squad.name : match.awaySquad?.name ?? match.squad.name}
          colour={viewedSquadId(match, viewerId) === match.squad.id ? match.lineup.teamColours.a : match.lineup.teamColours.b}
          viewerId={viewerId}
        />
      ) : (
        <FormationPitch players={match.players} viewerId={viewerId} generated={generated} teamColours={match.lineup.teamColours} />
      )}
    </View>
  );
}

function answerCopy(rsvp: MatchDetail['viewer']['rsvp']): string {
  if (rsvp === 'in') return "You're in";
  if (rsvp === 'conditional') return 'In if it locks';
  if (rsvp === 'waitlist') return 'On the waitlist';
  if (rsvp === 'out') return "You're out";
  return "You haven't answered";
}

function readinessCopy(match: MatchDetail): { label: string; value: string } {
  if (match.status === 'filling') {
    const needed = Math.max(0, match.minPlayers - match.counts.confirmed);
    return needed > 0
      ? { label: `${needed} MORE NEEDED`, value: `${needed === 1 ? 'One spot' : `${needed} spots`} before the match is on` }
      : { label: 'READY TO LOCK', value: 'The minimum turnout is confirmed' };
  }
  if (match.status === 'cancelled') return { label: 'MATCH CALLED OFF', value: 'Open the match for details' };
  return { label: 'MATCH IS ON', value: 'Line-up ready · everyone has been notified' };
}

function kickoffTimeLabel(match: MatchDetail): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: match.squad.timezone,
  }).format(new Date(match.kickoffAt));
}

function countdownCopy(kickoffAt: string, now: Date): string {
  const minutes = Math.ceil((new Date(kickoffAt).getTime() - now.getTime()) / 60_000);
  if (minutes <= 0) return 'Kickoff time reached';
  if (minutes < 60) return `Kickoff in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `Kickoff in ${hours}h${remainder === 0 ? '' : ` ${remainder}m`}`;
}

function HomeMatchBrief({
  match,
  now,
  onOpenMatch,
  onRsvpChange,
}: {
  match: MatchDetail;
  now: Date;
  onOpenMatch: () => void;
  onRsvpChange?: (input: RsvpInput) => void;
}) {
  const theme = useTheme();
  const readiness = readinessCopy(match);
  const editable = acceptsMatchActions(match.status) && onRsvpChange !== undefined;
  const changeRsvp = (event: GestureResponderEvent, rsvp: RsvpInput['rsvp']) => {
    event.stopPropagation();
    if (rsvp === 'out' && match.viewer.isHost) {
      onOpenMatch();
      return;
    }
    onRsvpChange?.({ rsvp });
  };
  return (
    <View style={[styles.brief, { borderColor: theme.border }]} accessibilityLabel="Next match essentials">
      <View style={[styles.briefSchedule, { borderColor: theme.border }]}>
        <ThemedText type="caption" themeColor="primary">NEXT UP</ThemedText>
        <ThemedText type="section">{`${kickoffTimeLabel(match)} · ${match.venue.name}`}</ThemedText>
        <View style={styles.briefSubline}>
          <ThemedText type="small" themeColor="textSecondary">{countdownCopy(match.kickoffAt, now)}</ThemedText>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open ${match.venue.name} in Maps`}
            onPress={() => { void Linking.openURL(mapsUrl(match.venue, Platform.OS)); }}
            style={({ pressed }) => pressed && styles.pressed}>
            <ThemedText type="caption" themeColor="primary">OPEN MAPS ›</ThemedText>
          </Pressable>
        </View>
      </View>
      <View style={styles.briefFooter}>
        {/* The readiness line below already says how many more are needed; never say it twice. */}
        <FormationTurnout counts={match.counts} minPlayers={match.minPlayers} filling={false} compact />
        {editable && (
          <View accessibilityRole="radiogroup" accessibilityLabel="Change your RSVP" style={styles.answerChoices}>
            {(['in', 'out'] as const).map((rsvp) => {
              const selected = match.viewer.rsvp === rsvp;
              return (
                <ActionButton
                  key={rsvp}
                  label={rsvp.toUpperCase()}
                  tone={selected ? 'primary' : 'secondary'}
                  accessibilityLabel={`Change RSVP to ${rsvp}`}
                  accessibilityState={{ selected }}
                  style={styles.answerChoice}
                  onPress={(event) => changeRsvp(event, rsvp)}
                />
              );
            })}
          </View>
        )}
        {!editable && <ThemedText type="smallBold" themeColor="primary">{answerCopy(match.viewer.rsvp)}</ThemedText>}
      </View>
      {match.status === 'filling' && (
        <ThemedText type="small" themeColor="warning">{`${readiness.label} · ${readiness.value}`}</ThemedText>
      )}
    </View>
  );
}

function FormationTurnout({ counts, minPlayers, filling, compact = false }: { counts: MatchCounts; minPlayers: number; filling: boolean; compact?: boolean }) {
  const theme = useTheme();
  const likely = counts.expectedTurnout === null ? null : Math.round(counts.expectedTurnout);
  const needed = Math.max(0, minPlayers - counts.confirmed);
  const notes = [
    ...((counts.comingLater ?? 0) > 0 ? [{ text: `+${counts.comingLater} coming later`, tone: 'textSecondary' as const }] : []),
    ...(counts.guestsPending > 0 ? [{ text: `${counts.guestsPending} pending`, tone: 'warning' as const }] : []),
    ...(filling && needed > 0 ? [{ text: `${needed} more needed`, tone: 'primary' as const }] : []),
  ];
  const label = [`${counts.confirmed} confirmed`, ...(likely === null ? [] : [`around ${likely} likely`]), ...notes.map(note => note.text)].join(', ');
  return (
    <View
      testID="match-turnout"
      accessibilityLabel={label}
      style={compact ? styles.briefTurnout : [styles.turnout, { borderColor: theme.border }]}>
      <View testID="turnout-numbers" style={styles.turnoutNumbers}>
        <View style={styles.turnoutStat}>
          <ThemedText type="section" style={[compact && styles.briefNumber, { color: theme.primary }]}>{counts.confirmed}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary" style={compact && styles.briefStatLabel}>Confirmed</ThemedText>
        </View>
        {likely !== null && (
          <View style={styles.turnoutStat}>
            <ThemedText type="section" style={compact && styles.briefNumber}>~{likely}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary" style={compact && styles.briefStatLabel}>Likely</ThemedText>
          </View>
        )}
      </View>
      {notes.length > 0 && (
        <View testID="turnout-notes" style={styles.turnoutNotes}>
          {notes.map(note => <ThemedText key={note.text} type={note.tone === 'primary' ? 'smallBold' : 'small'} themeColor={note.tone}>{note.text}</ThemedText>)}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wideRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.four },
  wideDetails: { flex: 1, minWidth: 300, gap: Spacing.three },
  stackedRow: { flexDirection: 'column', alignItems: 'stretch' },
  stackedDetails: { flex: 0, minWidth: 0, width: '100%' },
  wideSummary: { gap: Spacing.three },
  widePitchTap: { flexBasis: 380, flexShrink: 1, maxWidth: 440, minWidth: 300, alignSelf: 'center' },
  stackedPitchTap: { flexBasis: 'auto', flexShrink: 0, width: '100%', minWidth: 0, maxWidth: 440 },
  widePitch: { width: '100%', alignSelf: 'center' },
  widePitchFlat: { width: '100%', maxWidth: 300, alignSelf: 'center' },
  card: { gap: Spacing.three, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three, overflow: 'hidden' },
  phoneMatchTap: { gap: Spacing.three },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  squadLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  squadName: { flexShrink: 1, minWidth: 0 },
  heading: { gap: Spacing.one },
  turnout: {
    minHeight: 58,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.four,
    rowGap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  turnoutStat: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.one },
  turnoutNumbers: { flexDirection: 'row', alignItems: 'center', gap: Spacing.four, flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' },
  // Keep notes below the numbers on phones, but beside them when both groups fit.
  // The group's contents wrap independently; no fixed height or line limit hides a note.
  turnoutNotes: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap', flexBasis: 240, flexGrow: 1, flexShrink: 1, maxWidth: '100%', minWidth: 0 },
  brief: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three },
  briefSchedule: { gap: Spacing.half, paddingBottom: Spacing.two, borderBottomWidth: 1 },
  briefSubline: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  briefFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, flexWrap: 'wrap' },
  briefTurnout: { flexDirection: 'row', alignItems: 'center', columnGap: Spacing.four, rowGap: Spacing.two, flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' },
  briefNumber: { fontSize: 22, lineHeight: 26 },
  briefStatLabel: { fontSize: 9, lineHeight: 11 },
  answerChoices: { flexDirection: 'row', gap: Spacing.one },
  answerChoice: { minHeight: 34, minWidth: 44, borderRadius: Radius.sm, paddingHorizontal: Spacing.one, paddingVertical: Spacing.one },
  pressed: { opacity: 0.82 },
});
