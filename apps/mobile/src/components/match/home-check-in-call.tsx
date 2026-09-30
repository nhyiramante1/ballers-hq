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
  return <CheckInCallout prompt={prompt} onCheckIn={() => router.push(`/check-in/${match.id}?start=1` as never)} />;
}
