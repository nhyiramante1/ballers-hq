import { LAUNCH_UPDATE_BUDGET_MS, type LaunchUpdateResult } from './app-updates';

export const FOREGROUND_UPDATE_INTERVAL_MS = 30 * 60_000;
export type UpdateLaunchPhase = 'checking' | 'downloading' | 'covered' | 'ready';

export function updatesAllowed(platform: string, development: boolean, enabled: boolean, channel: string | null) {
  return platform !== 'web' && !development && enabled && channel !== null;
}

export function safeForegroundUpdate(pathname: string, mutationPending: boolean, inputFocused: boolean) {
  return pathname === '/' && !mutationPending && !inputFocused;
}

export function createLaunchUpdateController(deps: {
  enabled: boolean;
  foregroundAllowed: () => boolean;
  isActive: () => boolean;
  onPhase: (phase: UpdateLaunchPhase) => void;
  run: (options: { budgetMs: number; canReload: () => boolean; onDownloading: () => void }) => Promise<LaunchUpdateResult>;
  now?: () => number;
}) {
  const now = deps.now ?? Date.now;
  let generation = 0;
  let stopped = false;
  let opened = false;
  let backgroundAt: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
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
  const begin = (foreground: boolean) => {
    if (stopped || running) return;
    if (!deps.enabled || !deps.isActive() || (foreground && !deps.foregroundAllowed())) { ready(); return; }
    running = true;
    const token = ++generation;
    const deadline = now() + LAUNCH_UPDATE_BUDGET_MS;
    const current = () => !stopped && token === generation && now() < deadline &&
      deps.isActive() && (!foreground || deps.foregroundAllowed());
    deps.onPhase('checking');
    timer = setTimeout(ready, LAUNCH_UPDATE_BUDGET_MS);
    void Promise.resolve().then(() => deps.run({
      budgetMs: Math.max(0, deadline - now()), canReload: current,
      onDownloading: () => { if (current()) deps.onPhase('downloading'); },
    })).then(result => {
      if (stopped || token !== generation) return;
      if (result !== 'reloading') ready();
    }).catch(() => { if (!stopped && token === generation) ready(); });
  };
  return {
    start() { stopped = false; if (opened) ready(); else begin(false); },
    stop() { stopped = true; cancel(); },
    appState(next: string) {
      if (stopped || !deps.enabled) return;
      if (next !== 'active') {
        if (next === 'background' && backgroundAt === null) backgroundAt = now();
        if (running) ready();
        if (opened && deps.foregroundAllowed()) deps.onPhase('covered');
        return;
      }
      const elapsed = backgroundAt === null ? 0 : now() - backgroundAt;
      backgroundAt = null;
      if (elapsed >= FOREGROUND_UPDATE_INTERVAL_MS && deps.foregroundAllowed()) begin(true);
      else if (!running) ready();
    },
  };
}
