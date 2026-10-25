import type { MyProfile } from '@campus-ball/shared/contract';
import { RECRUIT_RESTORE_POINTS, RECRUITER_BADGE_THRESHOLD } from '@campus-ball/shared/rating/recruiting';
import { referralUrl } from '@campus-ball/shared/referrals';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Share, View } from 'react-native';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { ThemedText } from '@/components/themed-text';
import { useOgRevealStore } from '@/hooks/use-og-reveal-store';
import { presentRecruitingAnnouncement } from '@/lib/recruiting-announcement';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import { RecruitingHomeShortcut } from './recruiting-home-entry';

export const RECRUITING_ANNOUNCEMENT_TITLE = 'Win back what lateness cost you.';
export const RECRUITING_ANNOUNCEMENT_COPY = `Lost day-rating points for being late? Each friend who signs up with your code and joins a squad returns ${RECRUIT_RESTORE_POINTS} day-rating points taken for lateness in your last 10 games. ${RECRUITER_BADGE_THRESHOLD} recruits earn the Recruiter badge.`;

export function RecruitingHomeHint({ onOpen }: { onOpen(): void }) {
  return <View testID="recruiting-home-hint" style={{ gap: 10, paddingVertical: 8, alignItems: 'flex-start' }}>
    <RecruitingHomeShortcut unseen animateBadge={false} onPress={onOpen} hint="Opens your lateness recovery" />
    <ThemedText type="small" themeColor="textSecondary">Find it on Home, above your name</ThemedText>
  </View>;
}

/** No fetch: the Home profile already contains the code and reward summary. */
export function RecruitingAnnouncement({ profile }: { profile: MyProfile | null }) {
  const { mode } = useExperienceMode();
  const store = useOgRevealStore();
  const [open, setOpen] = useState(false);
  const [fallback, setFallback] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    if (profile) void presentRecruitingAnnouncement(profile, mode === 'real', store, () => setOpen(true), () => active).catch(() => {});
    return () => { active = false; setOpen(false); };
  }, [profile?.id, profile?.recruiting?.code, profile?.isFoundingMember, profile?.ogBadgeRevealedAt, mode, store]));
  if (!open || mode !== 'real' || !profile?.recruiting?.code) return null;
  const code = profile.recruiting.code;
  const openRecovery = () => { setOpen(false); router.push('/recruiting' as never); };
  return <AlertDialog title={RECRUITING_ANNOUNCEMENT_TITLE} message={RECRUITING_ANNOUNCEMENT_COPY}
    onDismiss={() => setOpen(false)} footnote={<>
      <RecruitingHomeHint onOpen={openRecovery} />
      {fallback && <ThemedText selectable>{fallback}</ThemedText>}
    </>}
    actions={[
      { label: 'See my restored points', emphasis: 'preferred', onPress: openRecovery },
      { label: 'Share my code', onPress: () => { void Share.share({ message: `Join me on Ballers HQ: ${referralUrl(code)}` })
        .then(() => setOpen(false)).catch(() => setFallback(`Share unavailable. Copy this link: ${referralUrl(code)}`)); } },
      { label: 'Maybe later', onPress: () => setOpen(false) },
    ]} />;
}
