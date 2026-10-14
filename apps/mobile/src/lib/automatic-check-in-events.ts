type Listener = () => void;

const scanListeners = new Set<Listener>();
const completionListeners = new Set<Listener>();

export function requestAutomaticCheckInScan(): void {
  for (const listener of scanListeners) listener();
}

export function subscribeToAutomaticCheckInScan(listener: Listener): () => void {
  scanListeners.add(listener);
  return () => scanListeners.delete(listener);
}

export function notifyAutomaticCheckInCompleted(): void {
  for (const listener of completionListeners) listener();
}

export function subscribeToAutomaticCheckInCompleted(listener: Listener): () => void {
  completionListeners.add(listener);
  return () => completionListeners.delete(listener);
}
