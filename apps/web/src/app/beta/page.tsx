import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME, APP_TAGLINE } from "@campus-ball/shared/config";

import { BallMark } from "@/components/brand/ball-mark";
import { PitchBackdrop } from "@/components/brand/pitch-backdrop";
import { PublicFooter } from "@/components/legal/public-footer";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/surfaces";
import { readAppStoreUrl } from "@/server/client-policy";

export const metadata: Metadata = {
  title: `Get ${APP_NAME}`,
  description: `Download ${APP_NAME}, sign in on the web, or get support.`,
};

/**
 * Public app access, retained at `/beta` so links shared during TestFlight keep working.
 *
 * The app is public now, so this page must not ask visitors to become testers, promise an email
 * invitation, or publish a dated list of features that have since shipped. The App Store URL is
 * validated through the same boundary as the installed-client update gate: a malformed value is
 * never rendered as the primary destination.
 */
export default function AppAccessPage() {
  const appStoreUrl = readAppStoreUrl(process.env.APP_STORE_URL);

  return (
    <div className="relative flex flex-1 flex-col">
      <PitchBackdrop className="pointer-events-none fixed inset-0 -z-10 h-full w-full text-border opacity-[0.28]" />

      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5">
          <BallMark size={26} className="text-primary" />
          <span className="text-sm font-bold uppercase tracking-[0.2em]">{APP_NAME}</span>
        </Link>
        <Link href="/support">
          <Button variant="ghost" size="sm">Support</Button>
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-12 px-6 pb-24 pt-8 sm:pt-14">
        <section className="flex flex-col gap-5">
          <p className="label-caps">Available now</p>
          <h1 className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
            Get {APP_NAME}
          </h1>
          <p className="max-w-2xl text-xl leading-relaxed text-foreground-muted">{APP_TAGLINE}</p>
          <p className="max-w-2xl text-base leading-relaxed text-foreground-muted">
            Call a match, get honest RSVPs, organise your squad, and know whether the game is
            actually happening before you leave home.
          </p>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            {appStoreUrl ? (
              <a href={appStoreUrl}>
                <Button size="lg" className="w-full sm:w-auto">Download on the App Store</Button>
              </a>
            ) : (
              <Link href="/support">
                <Button size="lg" className="w-full sm:w-auto">Get help installing</Button>
              </Link>
            )}
            <Link href="/sign-in">
              <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                Sign in on the web
              </Button>
            </Link>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          {[
            ["Call a match", "Choose the pitch, kickoff and number of players you need."],
            ["Get a real answer", "Everyone responds in one place, including conditional RSVPs."],
            ["Turn up together", "Reminders, check-in and attendance history keep the count honest."],
          ].map(([title, body]) => (
            <Panel key={title} className="p-5">
              <h2 className="font-semibold tracking-tight">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-foreground-muted">{body}</p>
            </Panel>
          ))}
        </section>

        <Panel accent className="flex flex-col gap-4 p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">Built around honest attendance</h2>
          <p className="leading-relaxed text-foreground-muted">
            Your squad can see whether you usually show and whether you checked in for a match.
            Guests awaiting approval remain separate from confirmed players, so the number people
            act on never quietly includes somebody who has not been verified.
          </p>
          <div className="flex flex-wrap gap-4 text-sm font-semibold">
            <Link className="text-primary underline" href="/privacy">Privacy</Link>
            <Link className="text-primary underline" href="/community-standards">Community standards</Link>
            <Link className="text-primary underline" href="/support">Support</Link>
          </div>
        </Panel>
      </main>

      <PublicFooter />
    </div>
  );
}
