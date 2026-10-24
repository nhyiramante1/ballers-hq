import { SITE_URL } from './config';

export const REFERRAL_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const REFERRAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const REFERRAL_ATTEMPT_WINDOW_MS = 20 * 60 * 1000;
export const REFERRAL_ATTEMPT_LIMIT = 5;
export function normalizeReferralCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(code) ? code : null;
}
export function referralUrl(code: string): string {
  return `${SITE_URL}/join?ref=${encodeURIComponent(code)}`;
}
export function referralWindowOpen(createdAt: string | Date, now: Date): boolean {
  const age = now.getTime() - new Date(createdAt).getTime();
  return age >= 0 && age <= REFERRAL_WINDOW_MS;
}
