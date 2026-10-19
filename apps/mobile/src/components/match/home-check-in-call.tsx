import type { MatchSummary } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { CheckInCallout } from '@/components/match/check-in-callout';
import { checkInPrompt } from '@/view-models/check-in-prompt';

/**
 * Home's copy of the check-in call, with its own clock: Home is often opened well before check-in
 * opens and left there, so the call has to appear at 30 minutes out without a reload.
 */
export function HomeCheckInCall({ match }: { match: MatchSummary }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const prompt = checkInPrompt(match, now);
  if (!prompt) return null;
  /**
   * #273. The same three destinations the notification actions resolve to, so an answer means the
   * same thing and lands in the same place whether it came from a lock screen or from Home.
   */
  return (
    <CheckInCallout
      prompt={prompt}
      onCheckIn={() => router.push(`/check-in/${match.id}?start=1` as never)}
      onOnMyWay={() => router.push(`/match/${match.id}?omw=1` as never)}
      onNotComing={() => router.push(`/match/${match.id}?notcoming=1` as never)}
    />
  );
}
