import type { MyProfile } from '@campus-ball/shared/contract';
import { RECRUIT_RESTORE_POINTS, RECRUITER_BADGE_THRESHOLD, RECRUIT_CLAWBACK_DAYS } from '@campus-ball/shared/rating/recruiting';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { PlayerBadge } from '@/components/player/player-badge';
import { useTheme } from '@/hooks/use-theme';

const points = (value: number) => String(Math.round(value * 100) / 100);
const GOLD = '#e4bc63';

export function RecruitingPanel({ profile, pending, onShare, onChoose }: {
  profile: MyProfile; pending: boolean; onShare(): void;
  onChoose(badge: 'founder' | 'recruiter'): void;
}) {
  const theme = useTheme();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const reward = profile.recruiting;
  if (!reward) return <ThemedText>Recruiting rewards are not available yet.</ThemedText>;
  const remaining = Math.max(0, reward.latenessLost - reward.restored);
  const recovery = reward.latenessLost > 0 ? Math.min(1, reward.restored / reward.latenessLost) : 0;
  const crewProgress = Math.min(reward.qualifiedCount, RECRUITER_BADGE_THRESHOLD);
  const unlocked = crewProgress === RECRUITER_BADGE_THRESHOLD;
  const invites = reward.invitesToRecoverAll ?? Math.ceil(remaining / RECRUIT_RESTORE_POINTS);
  const countdown = remaining <= 0 ? 'All your lateness points have been returned.'
    : reward.invitesToNextRating && reward.targetRating != null
      ? `${reward.invitesToNextRating} more ${reward.invitesToNextRating === 1 ? 'invite' : 'invites'} to reach ${reward.targetRating}`
      : `${invites} more ${invites === 1 ? 'invite wins' : 'invites win'} back all your lateness points`;
  return <View style={styles.page}>
    <View style={styles.heading}>
      <ThemedText type="caption" themeColor="textSecondary" style={styles.kicker}>YOUR COMEBACK</ThemedText>
      <ThemedText type="title" style={styles.title}>Win back what lateness cost you.</ThemedText>
    </View>

    <View style={styles.recovery} accessibilityLabel={`Restored by recruiting: ${points(reward.restored)} of ${points(reward.latenessLost)} day-rating points lost to lateness over your last 10 games.`}>
      {reward.latenessLost > 0 ? <>
      <ThemedText type="small" themeColor="textSecondary">{points(reward.latenessLost)} day-rating points taken for lateness</ThemedText>
      <View style={styles.heroRow}>
        <ThemedText testID="recruiting-returned-number" type="scoreboard" themeColor="primary" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}
          style={[styles.hero, { fontSize: Math.min(88, Math.floor(175 / ((points(reward.restored).length + 1) * 0.7))) }]}>+{points(reward.restored)}</ThemedText>
        <View style={styles.heroAside}>
          <ThemedText type="smallBold">day-rating points</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">returned from lateness</ThemedText>
        </View>
      </View>
      <View style={styles.between}>
        <ThemedText type="caption" themeColor="textSecondary">LOST · LAST 10 GAMES</ThemedText>
        <ThemedText type="smallBold">−{points(reward.latenessLost)}</ThemedText>
      </View>
      <View accessibilityRole="progressbar" accessibilityLabel="Lateness points restored"
        accessibilityValue={{ min: 0, max: reward.latenessLost || 1, now: reward.restored }}
        style={[styles.recoveryTrack, { backgroundColor: theme.backgroundSelected }]}>
        <View style={[styles.recoveryFill, { width: `${recovery * 100}%`, backgroundColor: theme.primary }]} />
      </View>
      <View style={styles.between}>
        <ThemedText type="small" themeColor="primary">{points(reward.restored)} returned</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{remaining > 0 ? `${points(remaining)} to go` : reward.latenessLost > 0 ? 'All caught up' : 'No lateness to recover'}</ThemedText>
      </View>
      <ThemedText type="small">{countdown}</ThemedText>
      </> : <ThemedText type="small">Nothing to win back. You have not lost points to lateness.</ThemedText>}
    </View>

    <View style={styles.invite}>
      <View style={[styles.ticket, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <View style={styles.ticketCode}>
          <ThemedText type="caption" themeColor="textSecondary" style={styles.kicker}>YOUR INVITE</ThemedText>
          <ThemedText type="code" selectable style={styles.code}>{reward.code ?? '······'}</ThemedText>
        </View>
        {remaining > 0 && <View style={[styles.ticketReward, { borderColor: theme.border }]}>
          <ThemedText type="section" themeColor="primary">+{RECRUIT_RESTORE_POINTS}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">back per recruit</ThemedText>
        </View>}
        {remaining > 0 && <><View style={[styles.notch, styles.topNotch, { backgroundColor: theme.background, borderColor: theme.border }]} />
        <View style={[styles.notch, styles.bottomNotch, { backgroundColor: theme.background, borderColor: theme.border }]} /></>}
      </View>
      <ActionButton label={remaining > 0 ? 'Invite a player' : 'Share my code'} accessibilityLabel="Share my code" disabled={pending || !reward.code} onPress={onShare}
        icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} />
    </View>

    <View style={styles.crew}>
      <View style={styles.between}>
        <ThemedText type="section">Build your crew</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{reward.qualifiedCount} joined</ThemedText>
      </View>
      <View style={styles.crewPath} accessibilityRole="progressbar" accessibilityLabel="Recruiter badge progress"
        accessibilityValue={{ min: 0, max: RECRUITER_BADGE_THRESHOLD, now: crewProgress }}>
        {Array.from({ length: RECRUITER_BADGE_THRESHOLD }, (_, i) => <View key={i} style={styles.crewStep}>
          <View style={[styles.crewDot, { borderColor: i < crewProgress ? theme.primary : theme.border,
            backgroundColor: i < crewProgress ? theme.primary : theme.backgroundElement }]}>
            <ThemedText style={[styles.dotText, { color: i < crewProgress ? theme.onPrimary : theme.textSecondary }]}>{i < crewProgress ? '✓' : i + 1}</ThemedText>
          </View>
          <View style={[styles.connector, { backgroundColor: i < crewProgress ? theme.primary : theme.border }]} />
        </View>)}
        <View style={[styles.award, { borderColor: unlocked ? GOLD : theme.border, backgroundColor: theme.backgroundElement, opacity: unlocked ? 1 : 0.5 }]}>
          <PlayerBadge kind="recruiter" size="md" />
        </View>
      </View>
      <View style={styles.between}>
        <ThemedText type="small" themeColor="textSecondary">{crewProgress}/{RECRUITER_BADGE_THRESHOLD} recruits</ThemedText>
        <ThemedText type="smallBold">{unlocked ? 'Recruiter unlocked' : 'Recruiter badge'}</ThemedText>
      </View>
    </View>

    {reward.earnedBadges.length > 0 && <View style={styles.wear}>
      <ThemedText type="caption" themeColor="textSecondary" style={styles.kicker}>ON YOUR SHIRT</ThemedText>
      <View style={styles.badges} accessibilityRole="radiogroup" accessibilityLabel="Displayed badge">
        {reward.earnedBadges.map(badge => {
          const selected = profile.displayedBadge === badge;
          return <Pressable key={badge} accessibilityRole="radio" accessibilityLabel={badge === 'founder' ? 'OG' : 'Recruiter'}
            accessibilityState={{ checked: selected, disabled: pending }} disabled={pending}
            onPress={() => { if (!selected) onChoose(badge); }}
            style={[styles.badgeChoice, { borderColor: selected ? GOLD : theme.border, backgroundColor: theme.backgroundElement }]}>
            <PlayerBadge kind={badge} size="sm" />
            <ThemedText type="smallBold">{badge === 'founder' ? 'OG' : 'Recruiter'}</ThemedText>
            {selected && <ThemedText type="small" style={{ color: GOLD }}>✓</ThemedText>}
          </Pressable>;
        })}
      </View>
    </View>}

    <View style={[styles.details, { borderColor: theme.border }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: detailsOpen }}
        onPress={() => setDetailsOpen(value => !value)} style={styles.detailsToggle}>
        <ThemedText type="small" themeColor="textSecondary">How this works</ThemedText>
        <ThemedText themeColor="textSecondary">{detailsOpen ? '−' : '+'}</ThemedText>
      </Pressable>
      {detailsOpen && <RecruitingRules profile={profile} />}
    </View>
  </View>;
}

export function RecruitingRules({ profile }: { profile: MyProfile }) {
  const reward = profile.recruiting;
  if (!reward) return null;
  return <View style={styles.rules}>
    <ThemedText type="small">A recruit signs up with your code and joins a squad. Each returns {RECRUIT_RESTORE_POINTS} day-rating points taken for lateness in your current 10 rated games, newest late game first.</ThemedText>
    <ThemedText type="small" themeColor="textSecondary">Your overall follows from the restored day scores through the normal formula, not +2 overall per recruit. Public results and match history, show rate and punctuality stay unchanged.</ThemedText>
    <ThemedText type="small" themeColor="textSecondary">Banked credit: {points(reward.banked)} day-rating points. Unused credit carries forward; the amount returned is recalculated with your current window.</ThemedText>
    <ThemedText type="small" themeColor="textSecondary">Points return as soon as your recruit qualifies. If they leave every squad or delete their account within {RECRUIT_CLAWBACK_DAYS} days, their points are taken back. After {RECRUIT_CLAWBACK_DAYS} days they count for good. A suspended recruit stops counting at any time.</ThemedText>
    <ThemedText type="small" themeColor="textSecondary">{RECRUITER_BADGE_THRESHOLD} recruits unlock Recruiter. Choose one earned badge for cards, rosters and lineups. Your first earned badge is the default; squad roles are separate.</ThemedText>
  </View>;
}

const styles = StyleSheet.create({
  page: { gap: 24 }, heading: { gap: 4 }, kicker: { letterSpacing: 1.6, fontSize: 10 }, title: { fontSize: 30, lineHeight: 35 },
  recovery: { gap: 9 }, heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  hero: { fontSize: 88, lineHeight: 102, letterSpacing: -4, fontVariant: ['tabular-nums'], flexShrink: 1 },
  heroAside: { gap: 1, flexShrink: 0 }, between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  recoveryTrack: { height: 10, borderRadius: 5, overflow: 'hidden' }, recoveryFill: { height: 10, borderRadius: 5 },
  invite: { gap: 10 }, ticket: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, position: 'relative', overflow: 'hidden' },
  ticketCode: { flex: 1, padding: 14, gap: 5 }, code: { fontSize: 25, lineHeight: 30, letterSpacing: 4, fontWeight: '700' },
  ticketReward: { width: 94, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderStyle: 'dashed', gap: 2 },
  notch: { position: 'absolute', width: 12, height: 12, borderRadius: 6, borderWidth: 1, right: 88 }, topNotch: { top: -7 }, bottomNotch: { bottom: -7 },
  crew: { gap: 10 }, crewPath: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2 },
  crewStep: { flex: 1, flexDirection: 'row', alignItems: 'center' }, crewDot: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dotText: { fontSize: 16, fontWeight: '800' }, connector: { height: 2, flex: 1, marginHorizontal: 7 },
  award: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  wear: { gap: 10 }, badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badgeChoice: { minHeight: 48, borderRadius: 24, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', gap: 8, alignItems: 'center' },
  details: { borderTopWidth: 1 }, detailsToggle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, rules: { gap: 12, paddingBottom: 16 },
});
