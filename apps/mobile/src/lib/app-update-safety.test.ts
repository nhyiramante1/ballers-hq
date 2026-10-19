import { describe, expect, it } from 'vitest';

import { appMutationPending, trackAppMutation } from './app-update-safety';

describe('update mutation interlock', () => {
  it('ignores reads while tracking overlapping writes and idempotent completion', () => {
    trackAppMutation()();
    trackAppMutation('HEAD')();
    expect(appMutationPending()).toBe(false);
    const finishFirst = trackAppMutation('post');
    const finishSecond = trackAppMutation('DELETE');
    expect(appMutationPending()).toBe(true);
    finishFirst();
    finishFirst();
    expect(appMutationPending()).toBe(true);
    finishSecond();
    expect(appMutationPending()).toBe(false);
  });
});
