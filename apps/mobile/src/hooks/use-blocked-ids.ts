import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';

/**
 * `'unknown'` until the read resolves, and it stays `'unknown'` if the read fails — CV-165.
 *
 * **Deliberately not a bare `Set`.** The profile screen learned this the expensive way: an
 * unreadable block state that defaults to "not blocked" is not a safe default, it is a confident
 * wrong answer. Here the consequence is milder than the no-op Block button that lesson came from
 * — an absent mark, not a broken control — but the shape should be the same one, so a caller has
 * to look at `state` to distinguish *"nobody is blocked"* from *"we could not find out"*.
 */
export type BlockedIds =
  | { state: 'unknown'; ids: ReadonlySet<string> }
  | { state: 'ready'; ids: ReadonlySet<string> };

const NONE: ReadonlySet<string> = new Set();

/**
 * The ids the viewer has blocked, for marking them wherever they are listed — CV-165.
 *
 * **`listUserBlocks` is what makes the badge one-directional, and that is not a coincidence.**
 * The endpoint returns rows where the caller is the *blocker*, so there is no shape of client bug
 * that can show somebody a mark for a block pointing at them. The rule — *a blocked person is
 * never told* — is enforced by which data exists here rather than by a filter a later change
 * could invert. The server's list query holds the matching half: it still hides anybody who
 * blocked the viewer, so those people never reach a row that could be marked at all.
 *
 * **Read per screen rather than through a provider, and refreshed on focus — CV-169.**
 *
 * The block set changes when this viewer blocks or unblocks someone, which happens on the profile
 * screen. **The first version read it on mount and assumed coming back was a remount. It is not.**
 * A profile is *pushed over* a list, so returning re-focuses a screen that never unmounted, the
 * mount effect never re-ran, and the badge stayed as it was before the block — the owner had to
 * leave far enough to unmount the list before a player he had just blocked was marked.
 *
 * `useFocusEffect` is what `profile.tsx`, `squad.tsx` and `account.tsx` already use for exactly
 * this, and `account.tsx` says why: these screens have things pushed over them.
 *
 * **Still no shared cache.** The original reasoning holds — a cache would need invalidating from
 * the profile screen, and a stale one would mark the wrong people. Focus was the missing trigger,
 * not a reason for a different design.
 */
export function useBlockedIds(): BlockedIds {
  const api = useMatchApi();
  const [blocked, setBlocked] = useState<BlockedIds>({ state: 'unknown', ids: NONE });

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    void (async () => {
      try {
        const blocks = await api.listUserBlocks();
        if (!cancelled) {
          setBlocked({ state: 'ready', ids: new Set(blocks.map((block) => block.blockedUserId)) });
        }
      } catch {
        /**
         * **Keep the ids we already had, and mark them stale — CV-169 rework.**
         *
         * The first version reset to `NONE` here, and the comment claimed that refusing to say
         * "nobody is blocked" was the point. **It was doing the opposite.** No consumer reads
         * `.state` — `squad.tsx`, `match/[id].tsx` and `manage.tsx` all call `ids.has(...)` and
         * nothing else — so an empty set *is* "nobody is blocked" at every call site.
         *
         * On a mount-only read that was one chance per screen. **On focus it is every return to
         * the list**, which is the journey this item exists to fix: block somebody, come back, and
         * one failed request quietly un-marks them. Stale marks are better than absent ones —
         * they were true a moment ago, and `state` still says they are no longer confirmed.
         */
        if (!cancelled) setBlocked((previous) => ({ state: 'unknown', ids: previous.ids }));
      }
    })();
    return () => { cancelled = true; };
  }, [api]));

  return blocked;
}
