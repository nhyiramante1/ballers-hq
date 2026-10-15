import type { MatchCounts, MatchDetail } from '@campus-ball/shared/contract';
import { lineupClosesAt, matchScheduledEnd } from '@campus-ball/shared/match-rules';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { OneSidePitch } from '@/components/lineup/one-side-pitch';
import { FormationPitch } from '@/components/lineup/formation-pitch';
import { MatchupStrip } from '@/components/match/matchup-strip';
import { ThemedText } from '@/components/themed-text';
import { SquadCrestMark } from '@/components/squad/squad-crest';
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

export function SquadNextMatch({
  match,
  viewerId,
  onPress,
  wideHome = false,
}: {
  match: MatchDetail;
  viewerId: string | null;
  onPress: () => void;
  /** Home alone opts into the wide side-by-side card; Squad and every phone keep the current stack. */
  wideHome?: boolean;
}) {
  const theme = useTheme();
  const generated = match.lineup.generatedAt !== null;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (match.status === 'cancelled') return;
    const kickoff = new Date(match.kickoffAt);
    const endedAt = match.endedAt ? new Date(match.endedAt) : null;
    const boundary = [endedAt ?? matchScheduledEnd(kickoff, match.durationMin), lineupClosesAt(kickoff, match.durationMin, endedAt)]
      .find(at => at.getTime() > Date.now());
    if (!boundary) return;
    const timer = setTimeout(() => setNow(new Date()), Math.min(boundary.getTime() - Date.now(), 2_147_483_647));
    return () => clearTimeout(timer);
  }, [match.kickoffAt, match.durationMin, match.endedAt, match.status, now]);
  const graceNotice = lineupGraceNotice(match, new Date());
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${matchTitle(match)} match at ${match.venue.name}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      {wideHome ? (
        <View style={styles.wideRow}>
          <View style={styles.wideDetails}>
            <MatchHeading match={match} viewerId={viewerId} />
            <FormationTurnout counts={match.counts} minPlayers={match.minPlayers} filling={match.status === 'filling'} />
            <HomeMatchDetails match={match} />
          </View>
          <MatchPitch match={match} viewerId={viewerId} generated={generated} wide />
        </View>
      ) : (
        <>
          <MatchHeading match={match} viewerId={viewerId} />
          <FormationTurnout counts={match.counts} minPlayers={match.minPlayers} filling={match.status === 'filling'} />
          <MatchPitch match={match} viewerId={viewerId} generated={generated} />
        </>
      )}
      {generated && match.lineup.isStale && (
        <ThemedText type="small" themeColor="warning">Lineup needs refreshing after a roster change.</ThemedText>
      )}
      {graceNotice && <ThemedText type="small" themeColor="textSecondary">{graceNotice}</ThemedText>}
    </Pressable>
  );
}

function MatchHeading({ match, viewerId }: { match: MatchDetail; viewerId: string | null }) {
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
            <ThemedText themeColor="textSecondary">
              {`${match.venue.name} · ${kickoffLabel(match.kickoffAt, match.squad.timezone)}`}
            </ThemedText>
          </>
        ) : (
          <>
            <View style={styles.squadLine}>
              <SquadCrestMark name={match.squad.name} crest={match.squad.crest} size={22} />
              <ThemedText type="caption" themeColor="primary" numberOfLines={1} style={styles.squadName}>
                {match.squad.name.toUpperCase()}
              </ThemedText>
            </View>
            <ThemedText type="section">{match.venue.name}</ThemedText>
            <ThemedText themeColor="textSecondary">{kickoffLabel(match.kickoffAt, match.squad.timezone)}</ThemedText>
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

const roleLabels: Record<MatchDetail['roles'][number]['kind'], string> = {
  ball: 'Ball',
  cones: 'Cones',
  bibs: 'Bibs',
  pump: 'Pump',
  keeper: 'Keeper',
};

function answerCopy(rsvp: MatchDetail['viewer']['rsvp']): string {
  if (rsvp === 'in') return "You're in";
  if (rsvp === 'conditional') return 'In if it locks';
  if (rsvp === 'waitlist') return 'On the waitlist';
  if (rsvp === 'out') return "You're out";
  return "You haven't answered";
}

function HomeMatchDetails({ match }: { match: MatchDetail }) {
  const theme = useTheme();
  const checkIn = match.viewer.hasCheckedIn
    ? 'You are checked in'
    : match.viewer.canCheckIn
      ? 'Open now'
      : 'Opens 30 minutes before kickoff';
  const roles = match.roles
    .map((role) => `${roleLabels[role.kind]} · ${role.claimedBy?.displayName ?? (role.isRequired ? 'Required' : 'Open')}`)
    .join('   ');
  return (
    <View style={styles.details} accessibilityLabel="Match essentials">
      <DetailRow label="CHECK-IN" value={checkIn} borderColor={theme.border} />
      <DetailRow label="YOUR ANSWER" value={answerCopy(match.viewer.rsvp)} borderColor={theme.border} />
      <DetailRow label="MATCH ROLES" value={roles || 'No roles assigned'} borderColor={theme.border} />
    </View>
  );
}

function DetailRow({ label, value, borderColor }: { label: string; value: string; borderColor: string }) {
  return (
    <View style={[styles.detailRow, { borderColor }]}>
      <ThemedText type="caption" themeColor="primary">{label}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{value}</ThemedText>
    </View>
  );
}

function FormationTurnout({ counts, minPlayers, filling }: { counts: MatchCounts; minPlayers: number; filling: boolean }) {
  const theme = useTheme();
  const likely = counts.expectedTurnout === null ? null : Math.round(counts.expectedTurnout);
  const needed = Math.max(0, minPlayers - counts.confirmed);
  return (
    <View
      accessibilityLabel={`${counts.confirmed} confirmed${likely === null ? '' : `, around ${likely} likely`}`}
      style={[styles.turnout, { borderColor: theme.border }]}>
      <View style={styles.turnoutStat}>
        <ThemedText type="section" style={{ color: theme.primary }}>{counts.confirmed}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">Confirmed</ThemedText>
      </View>
      {likely !== null && (
        <View style={styles.turnoutStat}>
          <ThemedText type="section">~{likely}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">Likely</ThemedText>
        </View>
      )}
      {counts.guestsPending > 0 && (
        <ThemedText type="small" themeColor="warning">{counts.guestsPending} pending</ThemedText>
      )}
      {filling && needed > 0 && (
        <ThemedText type="smallBold" themeColor="primary">{needed} more needed</ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wideRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.four },
  wideDetails: { flex: 1, minWidth: 0, gap: Spacing.three },
  widePitch: { width: '100%', maxWidth: 440, alignSelf: 'center' },
  widePitchFlat: { width: '100%', maxWidth: 300, alignSelf: 'center' },
  card: { gap: Spacing.three, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three, overflow: 'hidden' },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  squadLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  squadName: { flexShrink: 1, minWidth: 0 },
  heading: { gap: Spacing.one },
  turnout: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  turnoutStat: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.one },
  details: { gap: Spacing.two },
  detailRow: { minHeight: 52, justifyContent: 'center', gap: Spacing.half, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  pressed: { opacity: 0.82 },
});
