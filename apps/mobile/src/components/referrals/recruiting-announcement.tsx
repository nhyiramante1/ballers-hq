import type { MyProfile } from '@campus-ball/shared/contract';
import { RECRUIT_RESTORE_POINTS, RECRUITER_BADGE_THRESHOLD } from '@campus-ball/shared/rating/recruiting';
import { referralUrl } from '@campus-ball/shared/referrals';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Share } from 'react-native';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { ThemedText } from '@/components/themed-text';
import { useOgRevealStore } from '@/hooks/use-og-reveal-store';
import { presentRecruitingAnnouncement } from '@/lib/recruiting-announcement';
import { useExperienceMode } from '@/providers/experience-mode-provider';

export const RECRUITING_ANNOUNCEMENT_TITLE = 'Bring friends. Get lateness points back.';
export const RECRUITING_ANNOUNCEMENT_COPY = `Invite friends with your code. Each player who signs up with it and joins a squad restores ${RECRUIT_RESTORE_POINTS} lateness points to your overall rating, up to what you lost in your last 10 games. ${RECRUITER_BADGE_THRESHOLD} recruits earn the Recruiter badge.`;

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
  return <AlertDialog title={RECRUITING_ANNOUNCEMENT_TITLE} message={RECRUITING_ANNOUNCEMENT_COPY}
    onDismiss={() => setOpen(false)} footnote={fallback ? <ThemedText selectable>{fallback}</ThemedText> : undefined}
    actions={[
      { label: 'See my restored points', emphasis: 'preferred', onPress: () => { setOpen(false); router.push('/recruiting' as never); } },
      { label: 'Share my code', onPress: () => { void Share.share({ message: `Join me on Ballers HQ: ${referralUrl(code)}` })
        .then(() => setOpen(false)).catch(() => setFallback(`Share unavailable. Copy this link: ${referralUrl(code)}`)); } },
      { label: 'Maybe later', onPress: () => setOpen(false) },
    ]} />;
}
