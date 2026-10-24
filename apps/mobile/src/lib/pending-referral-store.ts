import { normalizeReferralCode } from '@campus-ball/shared/referrals';
import { nativeSecureStore } from './secure-store';

const KEY = 'campus-ball.pending-referral';
let memory: string | null = null;
export async function writePendingReferral(raw: string | null): Promise<void> {
  memory = normalizeReferralCode(raw);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, memory ?? '');
    else await nativeSecureStore()?.setItemAsync(KEY, memory ?? '');
  } catch { /* The current process still remembers the link if storage is unavailable. */ }
}
export async function readPendingReferral(): Promise<string | null> {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : await nativeSecureStore()?.getItemAsync(KEY);
    return memory ?? normalizeReferralCode(saved);
  } catch { return memory; }
}
