import { APP_NAME, APP_TAGLINE } from "@campus-ball/shared/config";
import { Button } from "@/components/ui/button";
import { Panel, StatusPill, Stat } from "@/components/ui/surfaces";

/**
 * Landing page. The example match below is explicitly labelled as an example — this
 * app's whole premise is that the numbers it shows are true, so a fake count presented
 * as real would undercut the thing being sold.
 */
export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="size-3 rounded-full bg-primary ring-4 ring-divider"
          />
          <span className="text-sm font-bold uppercase tracking-[0.2em]">
            {APP_NAME}
          </span>
        </div>
        <Button variant="ghost" size="sm">
          Sign in
        </Button>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-14 px-6 pb-24 pt-10 sm:pt-16">
        <div className="flex flex-col gap-6">
          <p className="label-caps">Campus football</p>
          <h1 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
            {APP_TAGLINE}
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-foreground-muted">
            Ball gets called in the group and nobody commits, because nobody can
            tell if anyone else will. So it dies — even when enough people wanted
            to play. This is the phone round, automated.
          </p>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Button size="lg">Call a ball</Button>
            <Button variant="secondary" size="lg">
              How it works
            </Button>
          </div>
        </div>

        <Panel accent className="p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex flex-col gap-1.5">
              <span className="label-caps">Example match</span>
              <h2 className="text-2xl font-semibold tracking-tight">
                Sarbah Field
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

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              title: "Tap in conditionally",
              body: "“I’m in if we hit 10.” Nobody has to be the one who commits first and turns up alone.",
            },
            {
              title: "No ball, no lock",
              body: "A match can’t go on without someone bringing one. Equipment is a blocker, not a nice-to-have.",
            },
            {
              title: "Late isn’t a no-show",
              body: "Check in whenever you arrive. Turning up late is a running joke; saying you’ll come and vanishing is the problem.",
            },
          ].map((card) => (
            <Panel key={card.title} className="p-5">
              <h3 className="text-base font-semibold tracking-tight">
                {card.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-foreground-muted">
                {card.body}
              </p>
            </Panel>
          ))}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl border-t border-divider px-6 py-6">
        <p className="text-xs text-foreground-muted">
          {APP_NAME} · built for Legon campus football
        </p>
      </footer>
    </div>
  );
}
