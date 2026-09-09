# CV-177 Google cold-start connection diagnosis

Date: 2026-09-08
Owner: Codex OG
Branch: `codex-og/cv-177-google-cold-start-diagnosis`
Status: repository and public-edge diagnosis complete; affected-device isolation still required

## Symptom boundary

On a cold iPhone or after resetting Location & Privacy, the first Google sign-in attempt opens an
authentication browser at `ball.nhyiramante.com` and reports that Safari could not connect to the
server. A second attempt immediately reaches Google. Apple sign-in succeeds in the same device
state.

This is a connection failure before an HTTP response, not an OAuth error response.

## Executed path

The mobile screen calls Better Auth's `signIn.social`. The installed `@better-auth/expo` 1.6.27
client performs these steps on native:

1. POST to the Better Auth server using native fetch.
2. Receive Google's authorization URL from that request.
3. Construct
   `https://ball.nhyiramante.com/api/auth/expo-authorization-proxy?authorizationURL=...`.
4. Pass that URL to Expo's `openAuthSessionAsync`.
5. On iOS, Expo opens it with `ASWebAuthenticationSession`.

The browser cannot display the Campus Ball hostname unless steps 1-4 have already succeeded.
Therefore the reported failure is after URL construction and after a native request to the same
origin. It lies in the authentication browser's separate DNS/TCP/TLS path, before the Expo proxy
can return its redirect to Google.

The implementation matches the supported flow: Expo documents `openAuthSessionAsync` as the iOS
authentication-browser API, and Better Auth documents relative callback conversion plus native
browser handling. No repository evidence supports replacing the proxy or adding an application
retry around OAuth.

## Public edge evidence

`ball.nhyiramante.com` is a Cloudflare-hosted DNS record pointing to the project-specific Vercel
CNAME `14cef2d6b0af215b.vercel-dns-017.com`.

Resolver results differed during the same diagnostic:

| Resolver | IPv4 answers |
| --- | --- |
| Windows configured resolver | `216.198.79.65`, `64.29.17.65` |
| Cloudflare `1.1.1.1` | `216.198.79.1`, `64.29.17.1` |
| Google `8.8.8.8` | `216.198.79.65`, `64.29.17.65` |

There is no AAAA answer. Vercel explicitly says third-party custom domains must not point an AAAA
record at Vercel, so absence alone is not a configuration finding.

From the author's current network, HTTPS is healthy: `/sign-in` returned 200 through
`64.29.17.65`, with DNS in 11ms, TCP in 34ms, TLS in 137ms, and first byte in 1.40s. The auth proxy
route also reached the deployed Better Auth handler and returned the expected 400 for a request
without `authorizationURL`.

Pinning the hostname and TLS SNI to each observed Vercel address also returned 200 from this
network: `216.198.79.1`, `216.198.79.65`, `64.29.17.1`, and `64.29.17.65`. This rules out a
globally broken deployment or certificate on one address; it does not test the owner's phone/ISP
route, which is the boundary implicated by the regional reports.

Current Vercel community incident reports independently reproduce regional TCP/TLS timeouts on
exactly `216.198.79.1`, `216.198.79.65`, and `64.29.17.65`, while other Vercel anycast endpoints or
the legacy target remain reachable. Reports include affected mobile networks and failures before
an application response. This is a strong match for CV-177, but it is not proof until the owner's
affected device/network isolates the same boundary.

References:

- [Expo SDK 57 WebBrowser](https://docs.expo.dev/versions/v57.0.0/sdk/webbrowser/)
- [Better Auth Expo integration](https://better-auth.com/docs/integrations/expo)
- [Vercel domain troubleshooting](https://vercel.com/docs/domains/troubleshooting)
- [Vercel regional edge/TLS report for the same IPs](https://community.vercel.com/t/production-outage-vercel-edge-tls-failures-on-wildcard-domains/47850)
- [Vercel ISP-path report for the same IPs](https://community.vercel.com/t/site-unreachable-from-oman-3-of-my-8-assigned-edge-ips-are-blackholed-and-dns-returns-only-those/45999)

## Required affected-device isolation

Run these as one short matrix from the same phone and network where the failure occurs. Resetting
privacy state before every row is unnecessary; the goal is to separate hostname reachability from
the OAuth flow.

1. In ordinary Safari, load `https://ball.nhyiramante.com/sign-in` before opening Campus Ball.
2. If it fails, immediately retry and record Wi-Fi versus cellular and whether a VPN or iCloud
   Private Relay is active.
3. If ordinary Safari succeeds, cold-start Campus Ball and tap Google once. Record whether the
   failing page still shows `ball.nhyiramante.com`.
4. Repeat once after switching between Wi-Fi and cellular. A network-dependent result supports an
   edge/ISP path failure; an app-only result points back to `ASWebAuthenticationSession`.
5. In Vercel, identify the project's stable `*.vercel.app` hostname and load its `/sign-in` route
   from the affected network as the Vercel custom-domain control. Do not substitute that hostname
   in application configuration yet.

Capture the exact time, network, visible hostname, and whether failure occurs before any HTTP page.
Those four facts are sufficient for a Vercel connectivity report and avoid collecting OAuth codes,
state, cookies, or other secrets.

## Decision and rollback boundary

Do not change mobile retry behavior, Better Auth state handling, callback URLs, `SITE_URL`, or the
submitted binary on present evidence. A retry cannot repair a browser page that is already open,
and replacing the Expo proxy would weaken the state/cookie flow.

If the affected-device matrix confirms the custom-domain edge path:

- first inspect Vercel's Domains page for the exact currently recommended CNAME;
- run Vercel's connectivity diagnostic from the affected network and report the returned edge IPs;
- ask Vercel to investigate the regional path;
- only with owner authorization, trial a documented Vercel DNS target with a recorded old value,
  TTL, validation check, and immediate rollback plan.

DNS mutation is a production change and is not authorized by this branch. No application code,
configuration, dependency, DNS record, deployment, or production system was changed here.
