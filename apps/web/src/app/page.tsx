import Link from "next/link";
import { APP_NAME, APP_TAGLINE } from "@campus-ball/shared/config";
import { Button } from "@/components/ui/button";
import { Panel, StatusPill, Stat } from "@/components/ui/surfaces";
import { PitchBackdrop } from "@/components/brand/pitch-backdrop";
import { BallMark } from "@/components/brand/ball-mark";
import { SessionNav } from "@/components/auth/session-nav";
import { SignedInHome } from "@/components/home/signed-in-home";
import { getSession } from "@/lib/session";
import { getDb } from "@campus-ball/db";
import { getDemoMatchHref } from "@/server/demo-match/service";
import { sessionSummary } from "@/lib/session-summary";
import { loadHomeMatches } from "@/lib/home-matches";
import { PublicFooter } from "@/components/legal/public-footer";
import { HowIBuiltThis } from "@/components/home/how-i-built-this";

/** The app's own web build (web app phase 1), served by this site at `/app`. */
const WEB_APP_PATH = "/app";

/**
 * Landing page, and — once you are signed in — the home screen.
 *
 * Every control here goes somewhere real. A button that does nothing when clicked is
 * worse than no button — and on a product whose entire pitch is "the information here
 * is true", a dead call-to-action undercuts the argument on the first tap.
 *
 * Signing in used to change only the name in the corner: you landed back on copy that
 * pitched the product to you as a stranger. The marketing page below is still exactly
 * right for someone who has not signed in, and wrong for everyone who has.
 */
export default async function Home() {
  const session = await getSession();
  const summary = sessionSummary(session);

  if (summary.signedIn && session) {
    return (
      <div className="relative flex flex-1 flex-col">
        <PitchBackdrop className="pointer-events-none fixed inset-0 -z-10 h-full w-full text-border opacity-[0.55]" />
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BallMark size={26} className="text-primary" />
            <span className="text-sm font-bold uppercase tracking-[0.2em]">
              {APP_NAME}
            </span>
          </Link>
          <div className="flex items-center gap-2">
            {/* CV-53. Present for a signed-in reader too, not only on the marketing branch:
                the people most likely to want this page are the ones already testing, and
                they never see the branch below. */}
            <Link href="/beta">
              <Button variant="ghost" size="sm">
                Get the app
              </Button>
            </Link>
            <SessionNav session={session} />
          </div>
        </header>
        <SignedInHome
          matches={await loadHomeMatches(session.user.id)}
        />
        <PublicFooter />
      </div>
    );
  }

  // Read after the signed-in branch returns, not alongside the session: the demo CTA is
  // marketing-only, so a signed-in home would otherwise pay for a row it never renders.
  const demoMatchHref = await getDemoMatchHref(getDb());

  return (
    <div className="relative flex flex-1 flex-col">
      <PitchBackdrop className="pointer-events-none fixed inset-0 -z-10 h-full w-full text-border opacity-[0.55]" />

      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5">
          <BallMark size={26} className="text-primary" />
          <span className="text-sm font-bold uppercase tracking-[0.2em]">
            {APP_NAME}
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/beta" className="hidden sm:block">
            <Button variant="ghost" size="sm">
              Get the app
            </Button>
          </Link>
          {/* Owner, 2026-10-06: someone who came only to use the app gets there in one tap. A plain
              anchor: /app is the app's own web build, served beside the site, not a Next route. */}
          <a href={WEB_APP_PATH}>
            <Button size="sm">Open the web app</Button>
          </a>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-6 pb-24 pt-6 sm:pt-12">
        {/* Owner, 2026-10-06: what went into building this is the page's main focus, so it comes first;
            then why it exists, the example match, and how it works. */}
        <HowIBuiltThis />

        <section className="flex flex-col gap-6" aria-labelledby="why-title">
          <p className="label-caps">Campus football</p>
          <h2 id="why-title" className="max-w-3xl text-3xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            {APP_TAGLINE}
          </h2>
          <p className="max-w-xl text-lg leading-relaxed text-foreground-muted">
            Someone posts &ldquo;ball at 4&rdquo; in the group chat. A few people
            react, nobody commits, and by 4:15 the game is dead, even when ten
            people wanted to play. On Ballers HQ you pledge to play if enough
            people do. When the count hits the number, every pledge becomes a
            yes and the whole squad hears the match is on.
          </p>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <a href={WEB_APP_PATH}>
              <Button size="lg" className="w-full sm:w-auto">
                Open the web app
              </Button>
            </a>
            {demoMatchHref ? (
              <Link href={demoMatchHref}>
                <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                  See a live match
                </Button>
              </Link>
            ) : null}
            <a href="#how-it-works">
              <Button variant="ghost" size="lg" className="w-full sm:w-auto">
                How it works
              </Button>
            </a>
          </div>
        </section>

        <Panel accent className="p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex flex-col gap-1.5">
              <span className="label-caps">Example match</span>
              <h2 className="text-2xl font-semibold tracking-tight">
                Phi Chi Field
              </h2>
              <p className="text-sm text-foreground-muted">
                Saturday · 4:00 PM · 90 minutes
              </p>
            </div>
            <StatusPill status="locked" />
          </div>

          <div className="mt-8 flex flex-wrap items-end gap-10 sm:gap-14">
            <Stat value={10} label="Confirmed" emphasis tone="primary" />
            <Stat value="~8" label="Likely to show" tone="muted" />
            <Stat value={2} label="Guests pending" tone="muted" />
          </div>

          <p className="mt-7 max-w-lg border-t border-divider pt-5 text-sm leading-relaxed text-foreground-muted">
            <span className="font-semibold text-foreground">
              Likely to show
            </span>{" "}
            is the sum of each player&rsquo;s real attendance history, not the raw
            count. It says out loud what everyone already quietly suspects.
          </p>
        </Panel>

        <section id="how-it-works" className="flex scroll-mt-8 flex-col gap-6">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            How it works
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                step: "01",
                title: "Tap in conditionally",
                body: "“I’m in if we hit 10.” Nobody has to be the one who commits first and turns up alone.",
              },
              {
                step: "02",
                title: "Full means bench",
                body: "Once a match is full, later sign-ups wait on the bench. If a starter drops, the first one on the bench moves up.",
              },
              {
                step: "03",
                title: "Late isn’t a no-show",
                body: "Check in whenever you arrive. Turning up late is a running joke; saying you’ll come and vanishing is the problem.",
              },
            ].map((card) => (
              <Panel key={card.step} className="p-5">
                <span className="font-mono text-xs font-bold text-primary">
                  {card.step}
                </span>
                <h3 className="mt-2 text-base font-semibold tracking-tight">
                  {card.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-foreground-muted">
                  {card.body}
                </p>
              </Panel>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
