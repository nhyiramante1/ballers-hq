import { LAUNCH_UPDATE_BUDGET_MS, type LaunchUpdateResult } from './app-updates';

export const REQUIRED_UPDATE_BACKOFF_MS = 10 * 60_000;

/** Session dedupe and retry policy. The banner owns the target and persistent reload guard. */
export function createRequiredUpdateController(deps: {
  isActive: () => boolean;
  isSafe: () => boolean;
  hasPending: () => boolean;
  hasAttempted: () => boolean;
  requireUpdate: () => void;
  restartPending: () => Promise<unknown>;
  run: (options: { budgetMs: number; canCheck: () => boolean; canReload: () => boolean }) => Promise<LaunchUpdateResult>;
  now?: () => number;
}) {
  const now = deps.now ?? Date.now;
  let stopped = false;
  let running = false;
  let requested = false;
  let settled = false;
  let waitingForPending = false;
  let retryAt = 0;
  const stateChanged = () => {
    if (stopped || !requested || !deps.isActive()) return;
    if (deps.hasAttempted()) { settled = true; requested = false; return; }
    if (deps.hasPending()) {
      waitingForPending = true;
      // restart() rechecks safety around SecureStore I/O and dedupes the target.
      if (!running && deps.isSafe()) void deps.restartPending().catch(() => undefined);
      return;
    }
    if (waitingForPending) {
      waitingForPending = false;
      requested = false;
      retryAt = now() + REQUIRED_UPDATE_BACKOFF_MS;
      return;
    }
    if (running || settled) return;
    requested = false;
    running = true;
    deps.requireUpdate();
    void Promise.resolve().then(() => deps.run({
      budgetMs: LAUNCH_UPDATE_BUDGET_MS,
      canCheck: () => !stopped && deps.isActive(),
      canReload: () => !stopped && deps.isActive() && deps.isSafe(),
    })).catch(() => 'failed' as const).then(result => {
      running = false;
      if (stopped) return;
      if (result === 'reloading' || deps.hasAttempted()) {
        settled = true;
        requested = false;
      } else if (deps.hasPending()) {
        requested = true;
        stateChanged();
      } else {
        // No available compatible update, offline, failure, or aborted check: wait for
        // another flagged response after backoff, not an autonomous retry loop.
        retryAt = now() + REQUIRED_UPDATE_BACKOFF_MS;
        requested = false;
      }
    });
  };
  return {
    signal() {
      if (stopped || running || settled || now() < retryAt) return;
      requested = true;
      deps.requireUpdate();
      stateChanged();
    },
    stateChanged,
    stop() { stopped = true; },
  };
}
