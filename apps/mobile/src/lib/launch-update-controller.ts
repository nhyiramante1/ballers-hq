import { LAUNCH_UPDATE_BUDGET_MS, type LaunchUpdateResult } from './app-updates';

export const FOREGROUND_UPDATE_INTERVAL_MS = 30 * 60_000;
export type UpdateLaunchPhase = 'checking' | 'downloading' | 'covered' | 'ready';

export function updatesAllowed(platform: string, development: boolean, enabled: boolean) {
  return platform !== 'web' && !development && enabled;
}

export function safeForegroundUpdate(pathname: string, mutationPending: boolean, inputFocused: boolean) {
  return pathname === '/' && !mutationPending && !inputFocused;
}

export function createLaunchUpdateController(deps: {
  enabled: boolean;
  foregroundAllowed: () => boolean;
  isActive: () => boolean;
  onPhase: (phase: UpdateLaunchPhase) => void;
  run: (options: { budgetMs: number; canCheck: () => boolean; canReload: () => boolean; onDownloading: () => void }) => Promise<LaunchUpdateResult>;
  now?: () => number;
}) {
  const now = deps.now ?? Date.now;
  let generation = 0;
  let stopped = true;
  let opened = false;
  let backgroundAt: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let coldStarted = false;
  let coldDeadline: number | null = null;
  const cancel = () => {
    generation++;
    running = false;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const ready = () => {
    cancel();
    opened = true;
    if (!stopped) deps.onPhase('ready');
  };
  const begin = (foreground: boolean, budgetMs = LAUNCH_UPDATE_BUDGET_MS, blocking = true) => {
    if (stopped || running) return;
    if (!deps.enabled || !deps.isActive() || (foreground && !deps.foregroundAllowed())) { ready(); return; }
    if (timer !== undefined) clearTimeout(timer);
    running = true;
    const token = ++generation;
    const deadline = now() + budgetMs;
    const current = () => !stopped && token === generation && now() < deadline &&
      deps.isActive() && (!foreground || deps.foregroundAllowed());
    if (!blocking) opened = true;
    deps.onPhase(blocking ? 'checking' : 'ready');
    timer = setTimeout(ready, budgetMs);
    void Promise.resolve().then(() => {
      if (!current()) return 'deferred' as const;
      if (!foreground) coldStarted = true;
      return deps.run({
        budgetMs: Math.max(0, deadline - now()), canCheck: current, canReload: () => blocking && current(),
        onDownloading: () => { if (blocking && current()) deps.onPhase('downloading'); },
      });
    }).then(result => {
      if (stopped || token !== generation) return;
      if (!coldStarted && !deps.isActive()) { running = false; return; }
      if (result !== 'reloading') ready();
    }).catch(() => { if (!stopped && token === generation) ready(); });
  };
  const beginCold = () => {
    const remaining = Math.max(0, coldDeadline! - now());
    if (!deps.isActive()) {
      if (!opened) {
        deps.onPhase('checking');
        if (timer !== undefined) clearTimeout(timer);
        timer = setTimeout(ready, remaining);
      }
      return;
    }
    begin(false, remaining > 0 ? remaining : LAUNCH_UPDATE_BUDGET_MS, remaining > 0 && !opened);
  };
  return {
    start() {
      stopped = false;
      if (!deps.enabled) { coldStarted = true; ready(); return; }
      if (coldStarted && opened) { ready(); return; }
      coldDeadline ??= now() + LAUNCH_UPDATE_BUDGET_MS;
      beginCold();
    },
    stop() { stopped = true; cancel(); },
    appState(next: string) {
      if (stopped || !deps.enabled) return;
      if (next !== 'active') {
        if (next === 'background' && backgroundAt === null) backgroundAt = now();
        if (!coldStarted) return;
        if (running) ready();
        if (opened && deps.foregroundAllowed()) deps.onPhase('covered');
        return;
      }
      if (!coldStarted) { backgroundAt = null; beginCold(); return; }
      const elapsed = backgroundAt === null ? 0 : now() - backgroundAt;
      backgroundAt = null;
      if (elapsed >= FOREGROUND_UPDATE_INTERVAL_MS && deps.foregroundAllowed()) begin(true);
      else if (!running) ready();
    },
  };
}
