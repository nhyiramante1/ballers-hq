import Image from "next/image";

export const BALLERS_HQ_DEEP_DIVE_URL =
  "https://nhyiramante.com/projects/ballers-hq";

/**
 * The figures the case study itself publishes (nhyiramante.com/projects/ballers-hq, Oct 2026). Written with
 * "+" exactly as there, so they stay true as the project grows.
 */
const BUILD_FACTS = [
  { value: "6 weeks", label: "First commit to App Store approval" },
  { value: "2,650+", label: "Commits" },
  { value: "3,400+", label: "Tests" },
  { value: "Live", label: "On the App Store" },
] as const;

/**
 * **What went into building this is the page's main focus (owner, 2026-10-06).** So it is the first thing
 * on the signed-out home and carries the page's `h1`; the product pitch follows it. The window opens the
 * case study's chapters, and its picture is those chapters (not the case study's hero, which repeats this
 * page's tagline).
 */
export function HowIBuiltThis() {
  return (
    <section
      id="how-i-built-this"
      aria-labelledby="how-i-built-this-title"
      className="flex scroll-mt-8 flex-col gap-7"
    >
      <div className="flex max-w-3xl flex-col gap-4">
        <p className="label-caps">Behind the build</p>
        <h1
          id="how-i-built-this-title"
          className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl"
        >
          How I built this
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-foreground-muted">
          Ballers HQ is the app I built so pickup football games actually
          happen. Here is what went into it, in seven chapters.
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
          <span
            aria-hidden
            className="shrink-0 text-sm font-semibold text-primary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          >
            ↗
          </span>
        </div>

        <div className="relative aspect-[8/5] overflow-hidden bg-panel-raised">
          <Image
            src="/projects/ballers-hq-preview.webp"
            alt="The case study's seven chapters: the problem, architecture, the database, testing and more"
            fill
            loading="eager"
            sizes="(min-width: 1024px) 976px, calc(100vw - 48px)"
            className="object-cover object-top transition-transform duration-300 group-hover:scale-[1.01]"
          />
        </div>
        <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
          <span className="text-base font-semibold text-foreground">
            Read how I built it
          </span>
          <span className="text-sm font-semibold text-primary" aria-hidden>
            Open ↗
          </span>
        </div>
      </a>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {BUILD_FACTS.map((fact) => (
          <div
            key={fact.label}
            className="rounded-xl border border-divider bg-panel/85 px-4 py-3"
          >
            <dd className="font-mono text-2xl font-bold tracking-tight text-primary">
              {fact.value}
            </dd>
            <dt className="mt-1 text-xs leading-snug text-foreground-muted">
              {fact.label}
            </dt>
          </div>
        ))}
      </dl>
    </section>
  );
}
