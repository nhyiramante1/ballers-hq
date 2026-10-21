import { useEffect } from 'react';
import { router } from 'expo-router';
import type { OgRevealProfile } from '@/view-models/og-reveal';
import { useOgRevealStore } from './use-og-reveal-store';
import { presentOgReveal } from '@/lib/present-og-reveal';

export function useHomeOgReveal(profile: OgRevealProfile | null) {
  const store = useOgRevealStore();
  useEffect(() => {
    if (profile) void presentOgReveal(profile, store, () => router.push('/og-badge-reveal' as never)).catch(() => {});
  }, [profile, store]);
}
