import * as Updates from 'expo-updates';
import { useEffect } from 'react';

import { checkAndApplyLaunchUpdate } from '@/lib/app-updates';

/** A headless root component: its effect starts only after the first application render. */
export function UpdateRuntime() {
  useEffect(() => {
    void checkAndApplyLaunchUpdate(Updates);
  }, []);

  return null;
}
