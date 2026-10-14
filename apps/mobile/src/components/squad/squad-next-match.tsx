import type { MatchCounts, MatchDetail } from '@campus-ball/shared/contract';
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
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';
import { usePitchStyle } from '@/hooks/use-pitch-style';
import { invitationSide } from '@/view-models/invitation-banner';
import { lineupView, ownSidePlayers, viewedSquadId } from '@/view-models/lineup-view';
import { matchTitle } from '@/view-models/match-title';

export function SquadNextMatch({
  match,
  viewerId,
  onPress,
}: {
  match: MatchDetail;
  viewerId: string | null;
  onPress: () => void;
}) {
  const theme = useTheme();
  const wideWeb = useWideWebLayout();
  const [pitchStyle] = usePitchStyle();
  // The flat drawing is tall and narrow (68:105), so it needs a tighter cap than the wide angled one.
  const flatPitch = lineupView(match, viewerId) !== 'own-side-only' || pitchStyle === 'flat';
  const generated = match.lineup.generatedAt !== null;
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
      {/*
        **Wide web puts the pitch beside the details (owner, 2026-10-14).** Stacked, the pitch started
        half way down a laptop screen and the team ran off the bottom even when capped. Side by side,
        the whole card and the whole team fit on one screen. Phones keep the stacked card.
      */}
      {wideWeb ? (
        <View style={styles.wideRow}>
          <View style={styles.wideDetails}>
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
            <FormationTurnout counts={match.counts} minPlayers={match.minPlayers} filling={match.status === 'filling'} />
          </View>
          {/*
            The same one-side drawing the match screen gives, for the same matches: a squad match whose opponent
            is private, **and one against a squad that is not on the app** (owner, 2026-09-30: Home drew the flat
            two-halves pitch for "vs Black Stars, not on the app" while the match screen drew ours alone).
          */}
          {/*
            Capped on wide web (owner, 2026-10-14): at full column width the pitch was taller than the
            screen, so the team could not be seen at once. Beside the details: flat 340px wide (about
            525px tall), angled 440px. Phones keep the full width.
          */}
          <View style={wideWeb ? (flatPitch ? styles.widePitchFlat : styles.widePitch) : undefined}>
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
        </View>
      ) : (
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
          <FormationTurnout counts={match.counts} minPlayers={match.minPlayers} filling={match.status === 'filling'} />
          {/*
            The same one-side drawing the match screen gives, for the same matches: a squad match whose opponent
            is private, **and one against a squad that is not on the app** (owner, 2026-09-30: Home drew the flat
            two-halves pitch for "vs Black Stars, not on the app" while the match screen drew ours alone).
          */}
          {/*
            Capped on wide web (owner, 2026-10-14): at full column width the pitch was taller than the
            screen, so the team could not be seen at once. Beside the details: flat 340px wide (about
            525px tall), angled 440px. Phones keep the full width.
          */}
          <View style={wideWeb ? (flatPitch ? styles.widePitchFlat : styles.widePitch) : undefined}>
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
        </>
      )}
      {generated && match.lineup.isStale && (
        <ThemedText type="small" themeColor="warning">Lineup needs refreshing after a roster change.</ThemedText>
      )}
    </Pressable>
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
  widePitch: { width: 440, flexShrink: 0 },
  widePitchFlat: { width: 340, flexShrink: 0 },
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
  pressed: { opacity: 0.82 },
});
