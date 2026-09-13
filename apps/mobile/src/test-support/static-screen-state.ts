export const USE_INITIAL_SCREEN_STATE = Symbol('use initial screen state');

type StateOverride = unknown | typeof USE_INITIAL_SCREEN_STATE;

let pending: StateOverride[] = [];

export function primeStaticScreenState(overrides: readonly StateOverride[]) {
  pending = [...overrides];
}

export function clearStaticScreenState() {
  pending = [];
}

export function assertStaticScreenStateConsumed() {
  if (pending.length !== 0) {
    throw new Error(`Static screen render left ${pending.length} state override(s) unused`);
  }
}

export function takeStaticScreenState() {
  if (pending.length === 0) return { overridden: false as const };
  const value = pending.shift();
  return value === USE_INITIAL_SCREEN_STATE
    ? { overridden: false as const }
    : { overridden: true as const, value };
}
