import { usePushRegistration } from '@/hooks/use-push-registration';

/**
 * Runs device registration for the whole app — CB-14's mobile half, wired.
 *
 * **A component rather than a call in `RootLayout`, because the hook needs the API.**
 * `useMatchApi` throws outside `MatchApiProvider`, and `RootLayout` is what renders that
 * provider — so the call has to happen in a child of it. This is that child, and it renders
 * nothing.
 *
 * **Mounted for signed-out readers too, deliberately.** The hook resolves the account itself
 * on each pass and skips when there is none; gating the mount on a session would mean the
 * component unmounts and remounts across sign-in, which is exactly the transition
 * `shouldRegister` needs to observe rather than be reset by.
 *
 * Codex New's second blocker was that nothing called the hook at all — a dead export is a
 * staged implementation, not CB-14's mobile half. This file is the difference.
 */
export function PushRegistration() {
  usePushRegistration();
  return null;
}
