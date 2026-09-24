import { Platform } from 'react-native';
import { FEEDBACK_PLATFORM } from '@campus-ball/shared/contract';

import { CLIENT_BUILD } from '@/lib/client-build';

/**
 * **What the app calls itself when reporting a problem.**
 *
 * The build number comes from the installed binary through CV-181's `client-build` seam, never from
 * JavaScript config: `eas.json` sets `appVersionSource: "remote"`, so `app.json`'s version is not
 * the number that shipped, and a value from there would look exactly as correct while being wrong.
 *
 * **Off device there is no binary to name**, so this says so rather than inventing one. A bug
 * reported from the browser demo is still worth having; a made-up version number is not.
 */
export function appRelease(): { appVersion: string; platform: (typeof FEEDBACK_PLATFORM)[number] } {
  const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
  return {
    appVersion: CLIENT_BUILD === null ? 'unreleased' : `build ${CLIENT_BUILD}`,
    platform,
  };
}
