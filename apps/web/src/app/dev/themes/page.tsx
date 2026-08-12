import { Button } from "@/components/ui/button";
import { Panel, StatusPill, Stat } from "@/components/ui/surfaces";

/**
 * Scheme comparison. Renders the real components — not swatch chips — because a
 * palette that looks fine as six squares can still fall apart the moment it has to
 * carry a button label, a muted caption and a status pill at the same time.
 *
 * Each scheme is shown in both modes side by side, since a scheme that only works in
 * one of them isn't finished.
 */

const SCHEMES = [
  {
    id: "floodlit",
    name: "Floodlit",
    pitch:
      "Neutral near-black ground; green demoted to an accent. Night football under lights.",
  },
  {
    id: "matchday",
    name: "Matchday",
    pitch:
      "Warm paper and ink with one strong red. A printed programme — terrace culture, not software.",
  },
  {
    id: "turf",
    name: "Turf",
    pitch:
      "Green stays the ground, at about half the chroma we have now. The restrained version of today.",
  },
] as const;

const MODES = ["dark", "light"] as const;

function Specimen() {
  return (
    <div className="flex flex-col gap-5 p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="label-caps">Next ball</span>
          <h3 className="text-xl font-bold tracking-tight">Phi Chi Field</h3>
          <p className="text-sm text-foreground-muted">Saturday · 4:00 PM</p>
        </div>
        <StatusPill status="locked" />
      </div>

      <Panel accent className="p-4">
        <div className="flex items-end gap-8">
          <Stat value={10} label="Confirmed" emphasis tone="primary" />
          <Stat value="~8" label="Likely" tone="muted" />
        </div>
      </Panel>

      <div className="flex flex-wrap gap-2">
        <StatusPill status="filling" />
        <StatusPill status="at_risk" />
        <StatusPill status="cancelled" />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm">I&rsquo;m in</Button>
        <Button size="sm" variant="secondary">
          In if it locks
        </Button>
        <Button size="sm" variant="ghost">
          I&rsquo;m out
        </Button>
      </div>

      <p className="text-sm leading-relaxed text-foreground-muted">
        Muted body copy, which is where most palettes quietly fail — it has to stay
        readable without competing with the headline.
      </p>
    </div>
  );
}

export default function ThemesPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-6 py-12">
      <header className="flex flex-col gap-2">
        <p className="label-caps text-primary">Dev / scheme explorer</p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Pick a direction
        </h1>
        <p className="max-w-2xl text-foreground-muted">
          Three candidates, each in both modes. All written in OKLCH and kept under
          chroma 0.16 — the current lime sits near 0.29, which is most of why it
          shouts. Tell me which one to build out and I&rsquo;ll delete the other two.
        </p>
      </header>

      {SCHEMES.map((scheme) => (
        <section key={scheme.id} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl font-bold tracking-tight">{scheme.name}</h2>
            <p className="max-w-2xl text-sm text-foreground-muted">
              {scheme.pitch}
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {MODES.map((mode) => (
              <div
                key={mode}
                data-scheme={scheme.id}
                data-mode={mode}
                className="overflow-hidden rounded-2xl border border-divider"
              >
                <div className="flex items-center justify-between border-b border-divider px-4 py-2">
                  <span className="label-caps">{mode}</span>
                  <span className="font-mono text-[0.6875rem] text-foreground-muted">
                    {scheme.id}/{mode}
                  </span>
                </div>
                <Specimen />
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
