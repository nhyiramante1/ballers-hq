/** Transport-to-runtime signal. Do not await update work from an API response. */
let queued = false;
let listener: (() => void) | null = null;

export function observeRequiredUpdate(response: Pick<Response, 'headers'>) {
  if (response.headers.get('X-Update-Required') !== '1') return;
  if (listener) listener();
  else queued = true;
}

export function subscribeRequiredUpdate(onRequired: () => void) {
  listener = onRequired;
  if (queued) { queued = false; onRequired(); }
  return () => { if (listener === onRequired) listener = null; };
}
