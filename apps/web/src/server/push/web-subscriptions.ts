import { createHash, ECDH } from "node:crypto";
import { isIP } from "node:net";

import { getDb, webPushSubscriptions, type Db } from "@campus-ball/db";
import type {
  DeleteWebPushSubscriptionOutcome,
  WebPushPublicKey,
  WebPushSubscriptionInput,
  WebPushSubscriptionRegistration,
} from "@campus-ball/shared/contract";
import { and, eq, inArray, isNotNull, lte } from "drizzle-orm";

import { ApiError } from "../errors";

const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;
const PUSH_ENDPOINT_MAX_LENGTH = 2048;
const CLEANUP_BATCH_SIZE = 250;

type BrowserFamily = "chrome" | "edge" | "firefox" | "safari" | "other";

function decodeBase64Url(value: string, label: string): Buffer {
  if (!BASE64URL.test(value)) {
    throw new ApiError("validation_failed", `${label} is not valid base64url`);
  }
  try {
    return Buffer.from(value, "base64url");
  } catch {
    throw new ApiError("validation_failed", `${label} is not valid base64url`);
  }
}

function isP256PublicKey(value: Buffer): boolean {
  if (value.length !== 65 || value[0] !== 4) return false;
  try {
    ECDH.convertKey(value, "prime256v1");
    return true;
  } catch {
    return false;
  }
}

function observedHostname(endpoint: string): string | null {
  try {
    const hostname = new URL(endpoint).hostname.toLowerCase();
    return hostname.length <= 253 ? hostname : null;
  } catch {
    return null;
  }
}

function refuseEndpoint(endpoint: string, reason: string): never {
  // Host and reason are sufficient to notice that a provider allowlist needs review. The opaque
  // endpoint path and browser credentials must never enter logs.
  console.warn("[web-push] subscription endpoint refused", {
    host: observedHostname(endpoint),
    reason,
  });
  throw new ApiError("validation_failed", "Browser push endpoint is not supported");
}

function bareIpHost(hostname: string): string {
  return hostname.startsWith("[") && hostname.endsWith("]")
    ? hostname.slice(1, -1)
    : hostname;
}

function isPrivateNetworkHost(hostname: string): boolean {
  const bare = bareIpHost(hostname);
  const version = isIP(bare);
  if (version === 4) {
    const [a = 0, b = 0] = bare.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || a >= 224;
  }
  if (version === 6) {
    const lower = bare.toLowerCase();
    return lower === "::" || lower === "::1" || lower.startsWith("fc") ||
      lower.startsWith("fd") || /^fe[89ab]/.test(lower) || lower.startsWith("::ffff:");
  }
  return hostname === "localhost" || hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") || hostname.endsWith(".internal");
}

function isAllowedPushService(hostname: string): boolean {
  return hostname === "fcm.googleapis.com" ||
    hostname === "updates.push.services.mozilla.com" ||
    hostname === "web.push.apple.com" ||
    (hostname.endsWith(".notify.windows.com") && hostname !== "notify.windows.com");
}

/** Validate the outbound destination before it is ever persisted for a later sender. */
export function validateWebPushEndpoint(endpoint: string): string {
  if (endpoint.length === 0 || endpoint.length > PUSH_ENDPOINT_MAX_LENGTH) {
    return refuseEndpoint(endpoint, "length");
  }
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return refuseEndpoint(endpoint, "url");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:") return refuseEndpoint(endpoint, "protocol");
  if (parsed.username !== "" || parsed.password !== "") return refuseEndpoint(endpoint, "credentials");
  if (parsed.hash !== "") return refuseEndpoint(endpoint, "fragment");
  if (parsed.port !== "" && parsed.port !== "443") return refuseEndpoint(endpoint, "port");
  if (isPrivateNetworkHost(hostname)) return refuseEndpoint(endpoint, "private_network");
  if (!isAllowedPushService(hostname)) return refuseEndpoint(endpoint, "host_allowlist");
  return parsed.toString();
}

export function coarseBrowserFamily(userAgent: string | null): BrowserFamily | null {
  if (!userAgent) return null;
  if (/\bEdg(?:A|iOS)?\//i.test(userAgent)) return "edge";
  if (/\b(?:Firefox|FxiOS)\//i.test(userAgent)) return "firefox";
  if (/\b(?:Chrome|CriOS)\//i.test(userAgent)) return "chrome";
  if (/\bSafari\//i.test(userAgent)) return "safari";
  return "other";
}

/** Derive a stable public identifier without introducing another secret or configuration value. */
export function webPushPublicConfig(
  env: { WEB_PUSH_VAPID_PUBLIC_KEY?: string } = {
    WEB_PUSH_VAPID_PUBLIC_KEY: process.env["WEB_PUSH_VAPID_PUBLIC_KEY"],
  },
): WebPushPublicKey {
  const publicKey = env.WEB_PUSH_VAPID_PUBLIC_KEY?.trim();
  if (!publicKey) throw new Error("WEB_PUSH_VAPID_PUBLIC_KEY is not configured");
  let decoded: Buffer;
  try {
    decoded = decodeBase64Url(publicKey, "VAPID public key");
  } catch {
    throw new Error("WEB_PUSH_VAPID_PUBLIC_KEY is invalid");
  }
  if (!isP256PublicKey(decoded)) {
    throw new Error("WEB_PUSH_VAPID_PUBLIC_KEY is invalid");
  }
  return {
    publicKey,
    keyId: createHash("sha256").update(publicKey).digest("base64url").slice(0, 16),
  };
}

function validateSubscriptionKeys(input: WebPushSubscriptionInput): void {
  const p256dh = decodeBase64Url(input.keys.p256dh, "Subscription p256dh key");
  if (!isP256PublicKey(p256dh)) {
    throw new ApiError("validation_failed", "Subscription p256dh key is invalid");
  }
  if (decodeBase64Url(input.keys.auth, "Subscription auth key").length !== 16) {
    throw new ApiError("validation_failed", "Subscription auth key is invalid");
  }
}

/**
 * Remove only rows still expired at deletion time. The repeated timestamp predicate prevents a
 * cleanup snapshot from deleting a subscription that was refreshed concurrently.
 */
export async function deleteExpiredWebPushSubscriptions(
  db: Db = getDb(),
  now = new Date(),
  limit = CLEANUP_BATCH_SIZE,
): Promise<number> {
  const candidates = await db.select({ id: webPushSubscriptions.id })
    .from(webPushSubscriptions)
    .where(and(
      isNotNull(webPushSubscriptions.expirationTime),
      lte(webPushSubscriptions.expirationTime, now),
    ))
    .limit(Math.max(1, Math.min(limit, CLEANUP_BATCH_SIZE)));
  if (candidates.length === 0) return 0;
  const deleted = await db.delete(webPushSubscriptions).where(and(
    inArray(webPushSubscriptions.id, candidates.map(({ id }) => id)),
    isNotNull(webPushSubscriptions.expirationTime),
    lte(webPushSubscriptions.expirationTime, now),
  )).returning({ id: webPushSubscriptions.id });
  return deleted.length;
}

export async function registerWebPushSubscription(
  db: Db = getDb(),
  args: {
    userId: string;
    input: WebPushSubscriptionInput;
    userAgent: string | null;
    now?: Date;
    config?: WebPushPublicKey;
  },
): Promise<WebPushSubscriptionRegistration> {
  const now = args.now ?? new Date();
  const config = args.config ?? webPushPublicConfig();
  const endpoint = validateWebPushEndpoint(args.input.endpoint);
  validateSubscriptionKeys(args.input);
  if (args.input.vapidKeyId !== config.keyId) {
    throw new ApiError("validation_failed", "Browser notification key changed; subscribe again");
  }
  const expirationTime = args.input.expirationTime === null
    ? null
    : new Date(args.input.expirationTime);
  if (expirationTime !== null && (!Number.isFinite(expirationTime.getTime()) || expirationTime <= now)) {
    throw new ApiError("validation_failed", "Browser push subscription is already expired");
  }

  await deleteExpiredWebPushSubscriptions(db, now);
  await db.insert(webPushSubscriptions).values({
    userId: args.userId,
    endpoint,
    p256dh: args.input.keys.p256dh,
    auth: args.input.keys.auth,
    expirationTime,
    vapidKeyId: config.keyId,
    userAgentFamily: coarseBrowserFamily(args.userAgent),
    lastSeenAt: now,
  }).onConflictDoUpdate({
    target: webPushSubscriptions.endpoint,
    set: {
      userId: args.userId,
      p256dh: args.input.keys.p256dh,
      auth: args.input.keys.auth,
      expirationTime,
      vapidKeyId: config.keyId,
      userAgentFamily: coarseBrowserFamily(args.userAgent),
      lastSeenAt: now,
    },
  });

  return {
    vapidKeyId: config.keyId,
    expirationTime: expirationTime?.toISOString() ?? null,
    lastSeenAt: now.toISOString(),
  };
}

export async function deleteWebPushSubscription(
  db: Db = getDb(),
  args: { userId: string; endpoint: string },
): Promise<DeleteWebPushSubscriptionOutcome> {
  const endpoint = validateWebPushEndpoint(args.endpoint);
  const deleted = await db.delete(webPushSubscriptions).where(and(
    eq(webPushSubscriptions.userId, args.userId),
    eq(webPushSubscriptions.endpoint, endpoint),
  )).returning({ id: webPushSubscriptions.id });
  return { removed: deleted.length > 0 };
}
