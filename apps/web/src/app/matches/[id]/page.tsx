import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@campus-ball/db";
import { APP_NAME } from "@campus-ball/shared/config";
import { BallMark } from "@/components/brand/ball-mark";
import { PitchBackdrop } from "@/components/brand/pitch-backdrop";
import { SessionNav } from "@/components/auth/session-nav";
import { AuthedMatchView } from "@/components/match/authed-match-view";
import { getSession } from "@/lib/session";
import { ApiError } from "@/server/errors";
import { createMatchService } from "@/server/match/service";

export const metadata: Metadata = { title: "Match" };

/**
 * The web app's authenticated match page.
 *
 * **This route exists because its absence was corrupting accounts.** The only actionable
 * thing on a member's home screen was a `MatchRow`, and it linked to `/m/[slug]` — the
 * public poster, which has no session awareness and whose only action is a *guest* tap-in.
 * So a signed-in member following their own navigation was offered a guest form, and taking
 * it created a `web_guest` shadow profile whose attendance attached to the shadow rather
 * than to the account they were signed into. CB-12 established that `isVerified` means "a
 * host approved a tap-in", not "has an account", so nothing downstream reconciles the two:
 * the count-integrity model this product is built on, broken by its own home screen.
 *
 * Three closures were on the table. The owner chose this one — an authenticated route
 * rather than making the poster session-aware or declaring web read-only — because it is
 * the only one that makes "I can't do anything else" false. Web already had a signed-in
 * home (CV-9) and a create screen (CV-12); this is the missing third of that set.
 *
 * **`/m/[slug]` is deliberately untouched.** It stays the cold-open surface a stranger
 * follows from a shared poster, on its narrower privacy-filtered schema. Two audiences, two
 * routes, rather than one route trying to tell them apart.
 *
 * Signed-out visitors are redirected rather than shown a read-only view, following
 * `/create`'s reasoning: there is no version of this screen that works without a session,
 * since every control on it is viewer-relative. Someone arriving here without one wants the
 * poster, and the poster is a route they can reach.
 */
export default async function AuthedMatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const { id } = await params;

  let match;
  try {
    match = await createMatchService(getDb()).get(id, session.user.id);
  } catch (cause) {
    // `get` throws `not_found` for a match that does not exist *and* for a draft the viewer
    // does not host — the service already decided what this viewer may know about, and
    // re-deriving that here would be a second copy of a visibility rule. Anything else is a
    // real fault and belongs in the error boundary rather than disguised as a 404.
    if (cause instanceof ApiError && cause.code === "not_found") notFound();
    throw cause;
  }

  return (
    <div className="relative flex flex-1 flex-col">
      <PitchBackdrop className="pointer-events-none fixed inset-0 -z-10 h-full w-full text-[color:var(--line)] opacity-[0.55]" />

      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5">
          <BallMark size={26} className="text-primary" />
          <span className="text-sm font-bold uppercase tracking-[0.2em]">{APP_NAME}</span>
        </Link>
        <SessionNav session={session} />
      </header>

      {/* CV-35 needs the viewer's own id to withhold a vouch on their own absence — the
          contract's `viewer` carries permissions but no identity. Threaded from the session
          already read above; no additional query. */}
      <AuthedMatchView match={match} viewerId={session.user.id} />
    </div>
  );
}
