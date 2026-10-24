import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { writePendingReferral } from '@/lib/pending-referral-store';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';

/** The root captures signed-out links before its entry redirect; this handles active accounts. */
export default function JoinScreen() {
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  useEffect(() => {
    let active = true;
    void writePendingReferral(ref ?? null).then(() => { if (active) router.replace('/profile'); });
    return () => { active = false; };
  }, [ref]);
  return <CenteredLoadingScreen label="Opening your invite…" />;
}
