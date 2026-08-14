import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { APP_NAME } from "@campus-ball/shared/config";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { BallMark } from "@/components/brand/ball-mark";
import { PitchBackdrop } from "@/components/brand/pitch-backdrop";
import { Panel } from "@/components/ui/surfaces";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

/**
 * Sign-in.
 *
 * Google is the only provider offered because it is the only one configured — `env.ts`
 * treats a half-configured provider as absent, and rendering a button for a provider the
 * server will reject is the dead call-to-action the landing page's own comment warns
 * about. Apple joins this page when enrolment clears; the shape already allows for it.
 */
export default async function SignInPage() {
  // Already signed in: this page has nothing to offer, and showing a sign-in button to
  // someone who is signed in reads as though their session was lost.
  if (await getSession()) redirect("/");

  return (
    <div className="relative flex flex-1 flex-col">
      <PitchBackdrop className="pointer-events-none fixed inset-0 -z-10 h-full w-full text-[color:var(--line)] opacity-[0.55]" />

      <header className="mx-auto flex w-full max-w-5xl items-center px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5">
          <BallMark size={26} className="text-primary" />
          <span className="text-sm font-bold uppercase tracking-[0.2em]">{APP_NAME}</span>
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-24">
        <Panel accent className="p-7 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Sign in</h1>
          <p className="mt-3 text-sm leading-relaxed text-foreground-muted">
            Your account is how a count stays honest — turning up and dropping out are both
            recorded against you, and neither means anything if anybody can be anyone.
          </p>

          <div className="mt-7">
            <GoogleSignInButton />
          </div>

          <p className="mt-6 border-t border-divider pt-5 text-xs leading-relaxed text-foreground-muted">
            Coming to watch a match someone shared with you? You don&rsquo;t need an
            account — open the link and tap in as a guest.
          </p>
        </Panel>
      </main>
    </div>
  );
}
