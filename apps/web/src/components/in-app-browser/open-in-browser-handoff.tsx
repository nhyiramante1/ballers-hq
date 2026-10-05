import { APP_NAME } from "@campus-ball/shared/config";

import type { InAppBrowserKind } from "@/view-models/public-match";

/**
 * **Getting out of an in-app browser — owner, 2026-10-05.** Snapchat's browser ignores every link that
 * would open an app (the `realballers://` buttons do nothing there; Safari and iMessage open them
 * fine), and no page can open Safari on its own. The way out is the browser's own button, so this
 * makes that button impossible to miss: a large copy of its icon, the steps, and in Snapchat an arrow
 * pinned over the real button.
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
              {browser === "snapchat"
                ? "Snapchat can't open apps."
                : "This browser can't open apps."}
            </p>
            <p className="text-base leading-snug text-foreground">
              {browser === "snapchat"
                ? "Tap this icon at the bottom of your screen, then tap "
                : "Open this page in your browser from the menu, then tap "}
              <span className="font-semibold">{buttonLabel}</span>
              {buttonLabel.includes(APP_NAME) ? "." : ` to go to ${APP_NAME}.`}
            </p>
          </div>
        </div>
      </aside>
      {browser === "snapchat" ? <SnapchatToolbarArrow /> : null}
    </>
  );
}

function SnapchatToolbarArrow() {
  return (
    <div
      aria-hidden="true"
      data-handoff-arrow="snapchat"
      className="pointer-events-none fixed bottom-[max(6px,env(safe-area-inset-bottom))] left-[69%] z-50 flex -translate-x-1/2 flex-col items-center gap-1 animate-bounce motion-reduce:animate-none"
    >
      <span className="rounded-full bg-primary px-3 py-1 text-sm font-bold text-on-primary shadow-lg">Tap here</span>
      <svg viewBox="0 0 24 24" className="h-10 w-10 text-primary drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]" fill="none">
        <path d="M12 3v15m0 0-6-6m6 6 6-6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function OpenInBrowserIcon() {
  return (
    <svg viewBox="0 0 32 32" className="h-14 w-14" fill="none" aria-hidden="true">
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
