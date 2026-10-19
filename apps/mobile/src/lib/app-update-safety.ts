let pendingMutations = 0;

export function appMutationPending() { return pendingMutations > 0; }

export function trackAppMutation(method = 'GET') {
  if (['GET', 'HEAD'].includes(method.toUpperCase())) return () => undefined;
  pendingMutations++;
  let finished = false;
  return () => {
    if (finished) return;
    finished = true;
    pendingMutations--;
  };
}
