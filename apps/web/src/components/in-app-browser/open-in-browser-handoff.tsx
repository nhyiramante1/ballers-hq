import type { InAppBrowserKind } from "@/view-models/public-match";

/**
 * **Getting out of an in-app browser — owner, 2026-10-05.** Snapchat's browser often ignores links that
 * would open an app (the `realballers://` buttons; Safari and iMessage open them fine), and no page can
 * open Safari on its own. The way out is the browser's own button, so this makes that button impossible
 * to miss: a large copy of its icon, the steps, and in Snapchat an arrow pinned over the real button.
 *
 * **A fallback, under the app button (owner, 2026-10-06).** Snapchat sometimes does open the app from the
 * button (the owner, twice, on a squad invitation), so the page offers the button first and this explains
 * what to do if it does nothing. It never claims the browser can't open apps.
 *
 * **Where the arrow points.** Snapchat's toolbar has five evenly spaced icons (back, forward, history,
 * open in browser, share); the open-in-browser icon is the fourth, centred about 69% across (owner's
 * screenshot, 2026-10-05). The page's viewport ends at the toolbar's top edge, so an arrow fixed to the
 * bottom of the page sits directly above it. Other in-app browsers put the control elsewhere, so they get
 * the steps without an arrow.
 */
export function OpenInBrowserHandoff({ browser, buttonLabel }: {
  browser: InAppBrowserKind;
  /** The page's own app button, named exactly, so the steps match what is on screen. */
  buttonLabel: string;
}) {
  return (
    <>
      <aside
        aria-label="Open this page in your browser"
        className="rounded-2xl border-2 border-primary/70 bg-primary/10 px-5 py-5 shadow-[0_0_0_1px_rgba(115,220,132,0.12),0_12px_32px_rgba(0,0,0,0.2)]"
      >
        <div className="flex items-center gap-5">
          <span
            aria-hidden="true"
            data-handoff-icon="open-in-browser"
            className="flex h-24 w-24 shrink-0 items-center justify-center rounded-3xl bg-primary text-on-primary shadow-[0_0_0_6px_rgba(115,220,132,0.18)]"
          >
            <OpenInBrowserIcon />
          </span>
          <div className="space-y-2 text-left">
            <p className="text-xl font-bold leading-tight text-foreground">
              If that doesn&apos;t open the app,
            </p>
            <p className="text-base leading-snug text-foreground">
              {browser === "snapchat"
                ? "tap this icon at the bottom of your screen to open this page in your browser, then tap "
                : "open this page in your browser from the menu, then tap "}
              <span className="font-semibold">{buttonLabel}</span>
              {" there."}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}

/**
 * **A solid bar along the bottom edge, not an arrow floating over the page** (owner, 2026-10-05: a loose
 * "Tap here" arrow landed on the squad page's "Get the app" button). Render it as the page's last child:
 * the spacer then ends the page, so no control can sit hidden behind the bar. Everything stays inside the
 * opaque bar and only the small arrow moves; the copy of the icon sits at the toolbar button's position
 * (about 69% across) and the arrow points down past the bar's bottom edge, at Snapchat's own button.
 * Snapchat only: other in-app browsers put their control elsewhere.
 */
export function InAppBrowserBottomBar({ browser }: { browser: InAppBrowserKind | null }) {
  if (browser !== "snapchat") return null;
  return (
    <>
      <div aria-hidden="true" className="h-28" />
      <div
        aria-hidden="true"
        data-handoff-arrow="snapchat"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 h-24 border-t-2 border-primary bg-panel-raised pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.35)]"
      >
        <p className="absolute left-4 top-1/2 w-[50%] -translate-y-1/2 text-base font-bold leading-tight text-foreground">
          Didn&apos;t open? Tap the icon just below to open this in your browser
        </p>
        <div className="absolute left-[69%] top-2 flex -translate-x-1/2 flex-col items-center gap-1">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary">
            <OpenInBrowserIcon className="h-7 w-7" />
          </span>
          <svg viewBox="0 0 24 24" className="h-7 w-7 text-primary animate-bounce motion-reduce:animate-none" fill="none">
            <path d="M12 3v15m0 0-6-6m6 6 6-6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </>
  );
}

function OpenInBrowserIcon({ className = "h-14 w-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <path d="M18 6h8v8M26 6 14.5 17.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M23 18v4.5a3.5 3.5 0 0 1-3.5 3.5h-10A3.5 3.5 0 0 1 6 22.5v-10A3.5 3.5 0 0 1 9.5 9H14"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
