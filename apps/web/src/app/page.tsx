import Link from "next/link";
import { APP_NAME, APP_TAGLINE } from "@campus-ball/shared/config";
import { Button } from "@/components/ui/button";
import { BallMark } from "@/components/brand/ball-mark";
import { SessionNav } from "@/components/auth/session-nav";
import { HomeAtmosphere } from "@/components/home/home-atmosphere";
import { HowIBuiltThis } from "@/components/home/how-i-built-this";
import { ThemeModeToggle } from "@/components/theme/theme-mode-toggle";
import { getSession } from "@/lib/session";
import { PublicFooter } from "@/components/legal/public-footer";

/** The app's own web build (web app phase 1), served by this site at `/app`. */
const WEB_APP_PATH = "/app";
const APP_STORE_URL =
  "https://apps.apple.com/us/app/ballers-hq/id6802320742";

/**
 * Marketing page for every visitor. The actual web app lives at `/app`.
 *
 * Every control here goes somewhere real. A button that does nothing when clicked is
 * worse than no button, and on a product whose entire pitch is "the information here
 * is true", a dead call-to-action undercuts the argument on the first tap.
 *
 * Signed out (owner, 2026-10-10): How I built this first, then the pitch, ending on Open the web app.
 * The How it works cards and the example match are gone; the case study covers them.
 */
export default async function Home() {
  const session = await getSession();

  return (
    <div className="relative flex flex-1 flex-col">
      <HomeAtmosphere />

      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5">
          <BallMark size={26} className="text-primary" />
          <span className="text-sm font-bold uppercase tracking-[0.2em]">
            {APP_NAME}
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeModeToggle />
          <a
            href={APP_STORE_URL}
            target="_blank"
            rel="noreferrer"
            className="hidden sm:block"
          >
            <Button variant="ghost" size="sm">
              Get the app
            </Button>
          </a>
          <a href={WEB_APP_PATH}>
            <Button size="sm">Open the web app</Button>
          </a>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-6 pb-24 pt-6 sm:pt-12">
        {session ? (
          <section aria-labelledby="signed-in-choices-title" className="flex flex-col gap-5 rounded-2xl border border-divider bg-panel/85 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2 id="signed-in-choices-title" className="text-xl font-bold">You&rsquo;re signed in</h2>
                <p className="text-sm text-foreground-muted">This is the website. Your matches and squads are in the web app.</p>
              </div>
              <SessionNav session={session} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <a href={WEB_APP_PATH} className="flex min-h-14 items-center justify-center rounded-xl bg-primary px-4 py-3 text-center font-semibold text-on-primary transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                Open the web app
              </a>
              <a href={APP_STORE_URL} target="_blank" rel="noreferrer" className="flex min-h-14 items-center justify-center rounded-xl border border-border bg-panel-raised px-4 py-3 text-center font-semibold transition hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                Get the iPhone app
              </a>
              <a href="#how-i-built-this" className="flex min-h-14 items-center justify-center rounded-xl border border-border bg-panel-raised px-4 py-3 text-center font-semibold transition hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                Explore this page
              </a>
            </div>
          </section>
        ) : null}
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
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
