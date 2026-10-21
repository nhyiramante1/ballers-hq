import { isIP } from 'node:net';
import { qstashRatingRevealUrl } from '../qstash/client';

export function validateRatingBackfillBase(value: string): string {
  const url = new URL(value);
  const host = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (value !== value.trim() || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
    url.pathname !== '/' || isIP(host) || !host.includes('.') ||
    ['localhost', 'local', 'localdomain', 'internal', 'lan'].some(suffix => host === suffix || host.endsWith(`.${suffix}`))) {
    throw new Error('Rating backfill requires an HTTPS public DNS origin, not a local/private host');
  }
  return url.origin;
}

export function ratingBackfillDestination(apply = false): string {
  const base = process.env.QSTASH_CALLBACK_BASE_URL;
  if (apply && !base) throw new Error('Set QSTASH_CALLBACK_BASE_URL or pass --base-url before applying the rating backfill');
  if (base) validateRatingBackfillBase(base);
  return qstashRatingRevealUrl();
}
