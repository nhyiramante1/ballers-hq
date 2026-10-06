import Image from "next/image";

export const BALLERS_HQ_DEEP_DIVE_URL =
  "https://nhyiramante.com/projects/ballers-hq";

export function HowIBuiltThis() {
  return (
    <section
      id="how-i-built-this"
      aria-labelledby="how-i-built-this-title"
      className="flex scroll-mt-8 flex-col gap-6"
    >
      <div className="max-w-2xl">
        <p className="label-caps">Behind the build</p>
        <h2
          id="how-i-built-this-title"
          className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
        >
          How I built this
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-foreground-muted sm:text-base">
          Ballers HQ is the app I built so pickup football games actually
          happen. See how the idea became an iPhone and web product.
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
            alt="Ballers HQ deep dive preview showing the app across three iPhone screens"
            fill
            sizes="(min-width: 1024px) 976px, calc(100vw - 48px)"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.01]"
          />
        </div>
      </a>
    </section>
  );
}
