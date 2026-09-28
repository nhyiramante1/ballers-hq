import * as Updates from 'expo-updates';
import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoadingBall } from '@/components/ui/loading-ball';
import { useTheme } from '@/hooks/use-theme';
import { checkAndApplyLaunchUpdate, LAUNCH_UPDATE_BUDGET_MS } from '@/lib/app-updates';

/**
 * Holds the loading screen while the launch looks for a live update, for at most
 * `LAUNCH_UPDATE_BUDGET_MS`. An update that arrives in time restarts the app underneath this same
 * screen, so a person sees one loading ball and then the app — not the entry screen, a restart and
 * the entry screen again (owner's build 20 first open, 2026-09-28). Development builds, web and an
 * offline launch pass straight through.
 */
const RELOAD_FALLBACK_MS = 5000;

export function LaunchUpdateGate({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const [ready, setReady] = useState(!Updates.isEnabled);

  useEffect(() => {
    if (ready) return;
    let active = true;
    let fallback: ReturnType<typeof setTimeout> | undefined;
    void checkAndApplyLaunchUpdate(Updates, { budgetMs: LAUNCH_UPDATE_BUDGET_MS }).then((result) => {
      if (!active) return;
      if (result !== 'reloading') {
        setReady(true);
        return;
      }
      // `reloading` keeps the loading screen up until the new bundle takes over. If the restart
      // somehow never comes, the app must still open: this screen runs on every launch.
      fallback = setTimeout(() => { if (active) setReady(true); }, RELOAD_FALLBACK_MS);
    });
    return () => {
      active = false;
      if (fallback) clearTimeout(fallback);
    };
  }, [ready]);

  if (ready) return children;
  // Drawn directly rather than through `Screen`, which needs the experience provider below this gate.
  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
      <LoadingBall label="Loading…" />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
