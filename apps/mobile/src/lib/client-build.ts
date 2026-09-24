import { nativeBuildVersion } from '@/lib/native-build-version';
import { SITE_URL } from '@campus-ball/shared/config';
import {
  type ClientBuildPolicy,
  parseClientBuild,
  parseClientBuildPolicy,
} from '@/view-models/client-build';

/** The header every request carries so the server can see which binary is talking to it — CV-181. */
export const CLIENT_BUILD_HEADER = 'X-Client-Build';

/**
 * **This build, as the binary itself reports it.**
 *
 * The native read is behind `native-build-version` on purpose — see that file. Nothing native is
 * imported here, so this module and everything that reaches it stay loadable in the test runner.
 *
 * `null` off device, where there is no binary to ask.
 */
export const CLIENT_BUILD: number | null = parseClientBuild(nativeBuildVersion());

/**
 * Spread into a request's headers. **Empty when the build is unknown**, so a non-native client
 * sends nothing rather than a header claiming a build it does not have.
 */
export function clientBuildHeaders(
  build: number | null = CLIENT_BUILD,
): Record<string, string> {
  return build === null ? {} : { [CLIENT_BUILD_HEADER]: String(build) };
}

/** Fetch the public policy. Any transport, status, or shape failure is left for the gate to fail open. */
export async function fetchClientBuildPolicy(
  fetcher: typeof fetch = fetch,
  baseUrl = process.env.EXPO_PUBLIC_API_URL ?? SITE_URL,
  build: number | null = CLIENT_BUILD,
): Promise<ClientBuildPolicy> {
  const response = await fetcher(new URL('/api/client-policy', baseUrl).toString(), {
    headers: clientBuildHeaders(build),
  });
  if (!response.ok) throw new Error(`Client policy request failed (${response.status})`);
  const policy = parseClientBuildPolicy(await response.json());
  if (!policy) throw new Error('Client policy response was invalid');
  return policy;
}
