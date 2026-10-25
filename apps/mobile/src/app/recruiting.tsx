import type { MyProfile } from '@campus-ball/shared/contract';
import { referralUrl } from '@campus-ball/shared/referrals';
import { useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';
import { Screen } from '@/components/ui/screen';
import { BackButton } from '@/components/ui/back-button';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { RecruitingPanel } from '@/components/referrals/recruiting-panel';
import { useMatchApi } from '@/hooks/use-match-api';
import { useExperienceMode } from '@/providers/experience-mode-provider';

export default function RecruitingScreen() {
  const api = useMatchApi();
  const { mode } = useExperienceMode();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    const deductionId = profile?.recruiting?.latestDeductionId;
    if (mode !== 'real' || !deductionId || !profile?.recruiting?.unseenLateness || seen.current === deductionId) return;
    seen.current = deductionId;
    // Runs after the loaded screen has rendered. Send only the audit actually displayed,
    // so a concurrent correction cannot be marked seen without ever being shown.
    void api.updateProfile({ recruitingSeen: deductionId }).then(setProfile).catch(() => {
      seen.current = null; setError('Could not clear your lateness indicator. Reopen this screen to try again.');
    });
  }, [api, mode, profile?.recruiting?.latestDeductionId, profile?.recruiting?.unseenLateness]);
  useEffect(() => {
    let active = true;
    if (mode === 'real') api.me().then(value => { if (active) setProfile(value); })
      .catch(() => { if (active) setError('Could not load your recruiting rewards.'); });
    return () => { active = false; };
  }, [api, mode]);
  async function choose(badge: 'founder' | 'recruiter') {
    setPending(true); setError(null);
    try { setProfile(await api.updateProfile({ displayedBadge: badge })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your badge.'); }
    finally { setPending(false); }
  }
  async function share() {
    if (!profile?.recruiting?.code) return;
    const url = referralUrl(profile.recruiting.code);
    try { await Share.share({ message: `Join me on Ballers HQ: ${url}` }); }
    catch { setFallback(url); }
  }
  if (mode === 'real' && !profile && !error) return <CenteredLoadingScreen label="Loading recruiting rewards…" />;
  return <Screen><BackButton />
    {mode !== 'real' ? <ThemedText>Recruiting is available with a real account.</ThemedText>
      : profile ? <RecruitingPanel profile={profile} pending={pending} onShare={() => { void share(); }} onChoose={badge => { void choose(badge); }} /> : null}
    {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}
    {!profile && mode === 'real' && error && <ActionButton label="Try again" onPress={() => {
      setError(null); api.me().then(setProfile).catch(() => setError('Could not load your recruiting rewards.'));
    }} />}
    {fallback && <ThemedText selectable>Share unavailable. Copy this link: {fallback}</ThemedText>}
  </Screen>;
}
