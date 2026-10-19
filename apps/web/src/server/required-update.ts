import { readBuildThreshold } from './client-policy';

/** Advisory only. Headerless legacy clients cannot implement this protocol. */
export function requiresBundleUpdate(request: Request, minimum: string | undefined): boolean {
  if (request.headers.get('X-Client-Platform') === 'web') return false;
  const raw = request.headers.get('X-App-Bundle-Sequence');
  if (raw === null || !/^\d+$/.test(raw)) return false;
  const sequence = Number(raw);
  return Number.isSafeInteger(sequence) && sequence < readBuildThreshold(minimum);
}
