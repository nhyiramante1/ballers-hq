import { APP_NAME } from '@campus-ball/shared/config';
import type { ReferralSummary } from '@campus-ball/shared/contract';
import { referralUrl } from '@campus-ball/shared/referrals';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { useMatchApi } from '@/hooks/use-match-api';
import { readPendingReferral, writePendingReferral } from '@/lib/pending-referral-store';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import { Spacing } from '@/constants/theme';
import { InviteField } from './invite-field';
import { InviteCodeCard } from './invite-code-card';

export function InviteCodeSection() {
  const api = useMatchApi();
  // Real accounts only. The guest demo runs on the mock, whose code is made up: sharing it
  // would send real people a link to a code the server has never issued.
  const { mode } = useExperienceMode();
  const real = mode === 'real';
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  useFocusEffect(useCallback(() => {
    if (!real) return;
    let active = true;
    // Retain the last summary during focus refresh; first load reserves the same card geometry.
    setFailed(false);
    Promise.all([api.referral(), readPendingReferral()]).then(([value, saved]) => {
      if (active) { setSummary(value); setInput(saved ?? ''); }
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [api, real]));
  if (!real || (summary && (!summary.available || !summary.code))) return null;
  const url = summary?.code ? referralUrl(summary.code) : null;
  async function apply() {
    setPending(true); setError(null);
    try {
      setSummary(await api.applyReferral({ code: input }));
      await writePendingReferral(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save that code.'); }
    finally { setPending(false); }
  }
  async function share() {
    if (!url) return;
    setPending(true); setFallback(null);
    try { await Share.share({ title: `Join ${APP_NAME}`, message: `Join me on ${APP_NAME}: ${url}` }); }
    catch { setFallback(url); }
    finally { setPending(false); }
  }
  return <View style={styles.section}>
    <InviteCodeCard code={summary?.code ?? null} qualifiedCount={summary?.qualifiedCount ?? null} pending={pending}
      failed={failed} onShare={() => { void share(); }}>
      <Pressable accessibilityRole="link" onPress={() => router.push('/recruiting' as never)} style={styles.link}>
        <ThemedText type="smallBold" themeColor="primary">See your recruits ›</ThemedText>
      </Pressable>
      {fallback && <ThemedText selectable>Share unavailable. Copy this link: {fallback}</ThemedText>}
      <View style={styles.inviter}>
        {summary?.canApply && <>
          <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Hide inviter field' : 'Have an inviter’s code?'} accessibilityState={{ expanded }} disabled={pending}
            onPress={() => setExpanded(value => !value)} style={styles.link}>
            <ThemedText type="small" themeColor="textSecondary">{expanded ? 'Hide inviter field' : 'Have an inviter’s code?'}</ThemedText>
          </Pressable>
          {expanded && <>
            <InviteField value={input} onChange={setInput} disabled={pending} />
            <ActionButton label={pending ? 'Saving…' : 'Save inviter'} disabled={pending || !input.trim()} onPress={() => { void apply(); }} />
          </>}
        </>}
        {summary?.attributed && <ThemedText type="small" themeColor="textSecondary">Your inviter is saved. Joining any squad counts once.</ThemedText>}
      </View>
      {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}
    </InviteCodeCard>
  </View>;
}
const styles = StyleSheet.create({
  section: { marginVertical: Spacing.three },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  inviter: { minHeight: 60, justifyContent: 'center', gap: Spacing.three },
});
