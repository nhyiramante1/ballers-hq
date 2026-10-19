import { liveRefreshMs } from '@/view-models/live-match';

type RefreshMatch = Parameters<typeof liveRefreshMs>[0];

export function startMatchLiveRefresh(match: RefreshMatch, refresh: () => Promise<void>): () => void {
  let active = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    if (!active || match.status === 'draft' || match.status === 'cancelled') return;
    const now = new Date();
    const kickoff = Date.parse(match.kickoffAt);
    const delay = now.getTime() < kickoff
      ? Math.min(2_147_483_647, kickoff - now.getTime())
      : liveRefreshMs(match, now);
    if (delay === null) return;
    timer = setTimeout(() => {
      void refresh().then(schedule, schedule);
    }, delay);
  };
  schedule();
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
