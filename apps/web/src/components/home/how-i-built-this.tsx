import styles from "./how-i-built-this.module.css";

const HUB_CAPTURES = [
  { theme: "light", loop: "/projects/ballers-hq-hub-loop.webp", still: "/projects/ballers-hq-hub.webp" },
  { theme: "dark", loop: "/projects/ballers-hq-hub-loop-dark.webp", still: "/projects/ballers-hq-hub-dark.webp" },
] as const;

export const BALLERS_HQ_DEEP_DIVE_URL =
  "https://nhyiramante.com/projects/ballers-hq";


/**
 * **What went into building this is the page's main focus (owner, 2026-10-06).** So it is the first thing
 * on the signed-out home and carries the page's `h1`. The window opens the case study's hub and shows
 * that hub (owner, 2026-10-10), so the click lands where the picture promised.
 */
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
          <span aria-hidden className="shrink-0 text-sm font-semibold text-primary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5">↗</span>
        </div>

        {/* Owner, 2026-10-10: the preview is what the click opens, the deep dive hub with its own looping
            pitch, captured from nhyiramante.com/projects/ballers-hq (1280 x 960 at 2x) in its light and its dark
            theme; the page shows the one matching its own mode (see the module CSS). Reduced motion gets the
            first frame. Plain picture elements: next/image would re-encode the animation. Lazy, so the hidden
            theme's file is never fetched. */}
        <div className="relative aspect-[4/3] overflow-hidden bg-panel-raised">
          {HUB_CAPTURES.map((capture) => (
            <picture key={capture.theme} className={`${styles.capture} ${styles[capture.theme]}`}>
              <source srcSet={capture.still} media="(prefers-reduced-motion: reduce)" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={capture.loop}
                alt="The Ballers HQ deep dive: Know who's actually coming, the pitch filling to 10 of 10, and 6 weeks, 2,650+ commits, 3,400+ tests"
                width={2048}
                height={1536}
                loading="lazy"
                className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.01]"
              />
            </picture>
          ))}
        </div>

        <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
          <span className="text-base font-semibold text-foreground">Read how I built it</span>
          <span className="text-sm font-semibold text-primary" aria-hidden>Open ↗</span>
        </div>
      </a>
    </section>
  );
}
