import { nativeSecureStore } from '@/lib/secure-store';

/**
 * **How a one-side lineup is drawn — owner, 2026-09-30:** *"an option to have the regular non slanted
 * pitch view for the only-one-team-on-the-pitch situations, a toggle that defaults my view."*
 *
 * Kept on this device, like the light/dark choice, and shared by every screen that draws one side
 * (Home's next match, the match screen), so flipping it in one place changes the default everywhere.
 */
export type PitchStyle = 'angled' | 'flat';
export const PITCH_STYLE_KEY = 'campus-ball.one-side-pitch-style';

export function parsePitchStyle(value: string | null | undefined): PitchStyle | null {
  return value === 'angled' || value === 'flat' ? value : null;
}

let current: PitchStyle = 'angled';
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

async function readStored(): Promise<string | null> {
  const store = nativeSecureStore();
  if (store) return store.getItemAsync(PITCH_STYLE_KEY);
  try {
    return globalThis.localStorage?.getItem(PITCH_STYLE_KEY) ?? null;
  } catch {
    return null;
  }
}

async function writeStored(value: PitchStyle): Promise<void> {
  const store = nativeSecureStore();
  if (store) return store.setItemAsync(PITCH_STYLE_KEY, value);
  try {
    globalThis.localStorage?.setItem(PITCH_STYLE_KEY, value);
  } catch {
    // A private window keeps the choice for this session only; the pitch still draws.
  }
}

function loadOnce() {
  if (loaded) return;
  loaded = true;
  readStored().then((stored) => {
    const parsed = parsePitchStyle(stored);
    if (parsed && parsed !== current) {
      current = parsed;
      emit();
    }
  }).catch(() => {
    // Unreadable storage keeps the angled default rather than failing the screen.
  });
}

export function pitchStyleSnapshot(): PitchStyle {
  return current;
}

export function subscribePitchStyle(listener: () => void): () => void {
  listeners.add(listener);
  loadOnce();
  return () => {
    listeners.delete(listener);
  };
}

export function setPitchStyle(next: PitchStyle): void {
  if (next === current) return;
  current = next;
  emit();
  void writeStored(next).catch(() => {});
}
