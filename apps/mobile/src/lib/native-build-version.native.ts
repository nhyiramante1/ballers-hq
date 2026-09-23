import * as Application from 'expo-application';

/**
 * The binary's own build number, on device — CV-181.
 *
 * `CFBundleVersion` on iOS, `versionCode` on Android. **Read from the installed app rather than
 * from any JavaScript config**, which is the point: `eas.json` sets `appVersionSource: "remote"`
 * with `autoIncrement`, so the real number lives in EAS and `app.json` does not carry it. A value
 * taken from JS config would look exactly as correct as this one and be wrong.
 *
 * Only Metro loads this file — it takes the `.native` extension on device and
 * `native-build-version.ts` everywhere else, which keeps `expo-application` out of the test
 * runner's module graph entirely.
 */
export function nativeBuildVersion(): string | null {
  return Application.nativeBuildVersion;
}
