export const BALLERS_HQ_DEEP_DIVE_URL =
  "https://nhyiramante.com/projects/ballers-hq";

const BUILD_FACTS = [
  { value: "6 weeks", label: "First commit to App Store approval" },
  { value: "2,650+", label: "Commits" },
  { value: "3,400+", label: "Tests" },
] as const;

/** The first public-home section and a faithful window into the linked case-study hub. */
export function HowIBuiltThis() {
  return (
    <section id="how-i-built-this" aria-labelledby="how-i-built-this-title" className="flex scroll-mt-8 flex-col gap-7">
      <div className="flex max-w-3xl flex-col gap-4">
        <p className="label-caps">Behind the build</p>
        <h1 id="how-i-built-this-title" className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          How I built this
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-foreground-muted">
          Ballers HQ is the app I built so pickup football games actually
          happen. Here is the product story, the decisions behind it, and what I
          learned while shipping it.
        </p>
      </div>

      <a
        href={BALLERS_HQ_DEEP_DIVE_URL}
        target="_blank"
        rel="noreferrer"
        aria-label="Read how Ballers HQ was built on nhyiramante.com"
        className="group overflow-hidden rounded-2xl border border-divider bg-panel/85 shadow-xl transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <div className="flex items-center gap-3 border-b border-divider bg-panel-raised px-4 py-3 sm:px-5">
          <span className="flex shrink-0 gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-foreground-muted/45" />
            <span className="size-2.5 rounded-full bg-foreground-muted/45" />
            <span className="size-2.5 rounded-full bg-primary" />
          </span>
          <span className="min-w-0 flex-1 truncate rounded-md border border-divider bg-panel px-3 py-1.5 text-center font-mono text-[0.6875rem] text-foreground-muted sm:text-xs">
            nhyiramante.com/projects/ballers-hq
          </span>
          <span aria-hidden className="shrink-0 text-sm font-semibold text-primary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5">↗</span>
        </div>

        <div className="grid min-h-[20rem] overflow-hidden bg-background sm:grid-cols-[1.15fr_0.85fr]">
          <div className="flex flex-col justify-center px-6 py-8 sm:px-9 sm:py-10">
            <p className="label-caps">Ballers HQ · iPhone and web · 2026</p>
            <p className="mt-4 max-w-lg text-3xl font-bold leading-[1.02] tracking-tight text-foreground sm:text-5xl">
              Know who&apos;s actually coming.
            </p>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-foreground-muted sm:text-base">
              Pledge to play if enough people do. When the count lands, every
              pledge turns into a yes at once.
            </p>
            <span className="mt-6 w-fit rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary shadow-lg">
              Get it on the App Store
            </span>
          </div>

          <div className="relative min-h-64 overflow-hidden border-t border-divider bg-panel-raised sm:min-h-0 sm:border-l sm:border-t-0">
            <div className="absolute inset-[12%] rotate-[-4deg] rounded-[1.75rem] border border-border bg-primary/10 shadow-xl transition-transform duration-500 group-hover:rotate-[-2deg] group-hover:scale-[1.02]">
              <div className="absolute inset-[7%] rounded-[1.35rem] border border-primary/45">
                <span className="absolute inset-y-0 left-1/2 border-l border-primary/45" />
                <span className="absolute left-1/2 top-1/2 size-[28%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/45" />
                <span className="absolute left-[12%] top-1/2 size-3 -translate-y-1/2 rounded-full bg-primary" />
                <span className="absolute right-[12%] top-1/2 size-3 -translate-y-1/2 rounded-full bg-primary" />
              </div>
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-3 border-t border-divider bg-panel/85">
          {BUILD_FACTS.map((fact) => (
            <div key={fact.label} className="border-r border-divider px-3 py-4 last:border-r-0 sm:px-5">
              <dd className="font-mono text-lg font-bold tracking-tight text-primary sm:text-2xl">{fact.value}</dd>
              <dt className="mt-1 text-[0.6875rem] leading-snug text-foreground-muted sm:text-xs">{fact.label}</dt>
            </div>
          ))}
        </dl>

        <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
          <span className="text-base font-semibold text-foreground">Read how I built it</span>
          <span className="text-sm font-semibold text-primary" aria-hidden>Open ↗</span>
        </div>
      </a>
    </section>
  );
}
