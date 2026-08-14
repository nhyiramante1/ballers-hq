import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { APP_NAME } from "@campus-ball/shared/config";
import { BallMark } from "@/components/brand/ball-mark";
import { PitchBackdrop } from "@/components/brand/pitch-backdrop";
import { CreateMatchForm } from "@/components/create/create-match-form";
import { SessionNav } from "@/components/auth/session-nav";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Call a ball" };

/**
 * Calling a ball on the web.
 *
 * This route is the thing CV-9's empty state pointedly refused to fake. `FirstBallPanel`
 * shipped with no button because there was nowhere for one to go, and the test asserting
 * its absence was written to fail the moment somebody added one — which is exactly what
 * happened here, on purpose.
 *
 * Signed-out visitors are redirected rather than shown a disabled form: a match belongs to
 * whoever called it, so there is no version of this screen that works without a session,
 * and letting someone fill in six fields before discovering that is worse than sending
 * them to sign in first.
 */
export default async function CreateMatchPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");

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

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 pb-24 pt-4 sm:pt-8">
        <div className="flex flex-col gap-3">
          <p className="label-caps">Call a ball</p>
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            New match
          </h1>
          {/* States the mechanism rather than selling it. The person reading this already
              decided to call a ball; what they need is to know that answering is the
              point, and that the threshold is what turns it real. */}
          <p className="max-w-xl text-base leading-relaxed text-foreground-muted">
            Everyone gets asked at once. It becomes a real match the moment enough people
            say yes and someone has the ball.
          </p>
        </div>

        <CreateMatchForm />
      </main>
    </div>
  );
}
