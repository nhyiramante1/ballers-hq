import { nativeBuildVersion } from '@/lib/native-build-version';
import { nativeUpdateId } from './native-update-id';
import { BUNDLE_SEQUENCE } from './bundle-sequence';
import { observeRequiredUpdate } from './required-update-signal';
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
/**
 * **What this JavaScript bundle can show, declared by the bundle itself — C3 review.** A live update
 * keeps the native build number, so the server cannot tell from `X-Client-Build` whether this bundle
 * names social platforms; build 20's first bundle labels every handle "Snapchat". Sent only by a
 * bundle that really does name them.
 */
export const CLIENT_CAPABILITIES_HEADER = 'X-Client-Capabilities';
export const CLIENT_CAPABILITIES: readonly string[] = ['social-platform'];

/**
 * **The web build names itself (owner, 2026-10-06).** It is exported from the deployed tree, so the
 * server treats it as current; it never claims a native build number. Since web app phase 1 it is
 * served from the API's own origin (`ball.nhyiramante.com/app`), so these headers are same-origin and
 * cost no CORS preflight. Without them every web request read as Build 19, and a fresh web account
 * could not choose a role.
 */
export const CLIENT_PLATFORM_HEADER = 'X-Client-Platform';

export function clientBuildHeaders(
  build: number | null = CLIENT_BUILD,
  platform?: string,
  updateId = nativeUpdateId(),
): Record<string, string> {
  const capabilities = { [CLIENT_CAPABILITIES_HEADER]: CLIENT_CAPABILITIES.join(',') };
  if (platform === 'web') return { [CLIENT_PLATFORM_HEADER]: 'web', ...capabilities };
  const bundle = { 'X-App-Bundle-Sequence': String(BUNDLE_SEQUENCE), 'X-App-Update-Id': updateId ?? 'embedded' };
  if (build !== null) return { [CLIENT_BUILD_HEADER]: String(build), ...capabilities, ...bundle };
  if (platform === 'ios' || platform === 'android' || updateId !== null) return { ...capabilities, ...bundle };
  return {};
}

/** Fetch the public policy. Any transport, status, or shape failure is left for the gate to fail open. */
export async function fetchClientBuildPolicy(
  fetcher: typeof fetch = fetch,
  baseUrl = process.env.EXPO_PUBLIC_API_URL ?? SITE_URL,
  build: number | null = CLIENT_BUILD,
): Promise<ClientBuildPolicy> {
  const headers = clientBuildHeaders(build);
  const response = await fetcher(new URL('/api/client-policy', baseUrl).toString(), { headers });
  if (headers['X-App-Bundle-Sequence']) observeRequiredUpdate(response);
  if (!response.ok) throw new Error(`Client policy request failed (${response.status})`);
  const policy = parseClientBuildPolicy(await response.json());
  if (!policy) throw new Error('Client policy response was invalid');
  return policy;
}
