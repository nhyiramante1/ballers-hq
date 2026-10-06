import { CREST_COLOUR_HEX } from "@campus-ball/shared";
import { APP_NAME } from "@campus-ball/shared/config";
import { initialsFor } from "@campus-ball/shared/avatar";
import type { SquadSearchResult } from "@campus-ball/shared/contract";
import { crestPlate } from "@campus-ball/shared/squad";

import { InAppBrowserBottomBar, OpenInBrowserHandoff } from "@/components/in-app-browser/open-in-browser-handoff";
import type { InAppBrowserKind } from "@/view-models/public-match";
import { BallMark } from "@/components/brand/ball-mark";

function SquadCrest({ squad }: { squad: SquadSearchResult }) {
  if (squad.crest === null) {
    return (
      <span
        aria-hidden
        className="flex size-24 items-center justify-center rounded-full border border-border bg-panel-raised text-2xl font-bold"
      >
        {initialsFor(squad.name)}
      </span>
    );
  }

  const asset = `/crest/${squad.crest.id}`;
  const layer = (suffix: "primary" | "secondary", colour: string) => ({
    backgroundColor: colour,
    maskImage: `url(${asset}-${suffix}.webp)`,
    WebkitMaskImage: `url(${asset}-${suffix}.webp)`,
    maskPosition: "center",
    WebkitMaskPosition: "center",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskSize: "contain",
    WebkitMaskSize: "contain",
  });

  return (
    <span
      aria-hidden
      className="relative flex size-24 items-center justify-center overflow-hidden rounded-full border border-border"
      style={{ backgroundColor: crestPlate(squad.crest.primary) }}
    >
      <span className="absolute inset-[14%]" style={layer("secondary", CREST_COLOUR_HEX[squad.crest.secondary])} />
      <span className="absolute inset-[14%]" style={layer("primary", CREST_COLOUR_HEX[squad.crest.primary])} />
    </span>
  );
}

export function PublicSquadLink({
  squad,
  appStoreUrl,
  inAppBrowser = null,
}: {
  squad: SquadSearchResult;
  appStoreUrl: string | null;
  /** The in-app browser this page was opened in, if any (owner, 2026-10-05). */
  inAppBrowser?: InAppBrowserKind | null;
}) {
  return (
    <main className="mx-auto flex min-h-[80vh] w-full max-w-xl flex-col justify-center gap-6 px-5 py-12 sm:px-8">
      <div className="flex items-center gap-2 text-primary">
        <BallMark size={24} />
        <span className="label-caps text-primary">{APP_NAME}</span>
      </div>
      <section className="flex flex-col items-center gap-5 rounded-2xl border border-border bg-panel p-7 text-center shadow-sm sm:p-9">
        <SquadCrest squad={squad} />
        <div className="space-y-2">
          <p className="label-caps">Squad invitation</p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{squad.name}</h1>
          <p className="text-foreground-muted">
            {squad.memberCount} {squad.memberCount === 1 ? "member" : "members"} · Join them on {APP_NAME}.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
          <a
            className="inline-flex h-14 items-center justify-center rounded-2xl bg-primary px-7 font-semibold text-on-primary hover:bg-primary-hover"
            href={`realballers://s/${squad.handle}`}
          >
            Open in the app
          </a>
          {appStoreUrl !== null && (
            <a
              className="inline-flex h-14 items-center justify-center rounded-2xl border border-border bg-panel-raised px-7 font-semibold hover:border-primary/60 hover:bg-panel"
              href={appStoreUrl}
            >
              Get the app
            </a>
          )}
        </div>
        {/* An in-app browser (Snapchat) often ignores the app link above, so the way out sits right
            under the buttons, exactly as on the match page (owner, 2026-10-06: button first). */}
        {inAppBrowser ? <div className="w-full"><OpenInBrowserHandoff browser={inAppBrowser} buttonLabel="Open in the app" /></div> : null}
      </section>
      <InAppBrowserBottomBar browser={inAppBrowser} />
    </main>
  );
}

export function ClosedSquadLink() {
  return (
    <main className="mx-auto flex min-h-[80vh] w-full max-w-xl flex-col justify-center gap-5 px-5 py-12 sm:px-8">
      <BallMark size={34} className="text-foreground-muted" />
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">This squad link isn&apos;t open</h1>
      <p className="text-foreground-muted">
        Ask the squad to share an active public invitation, or open {APP_NAME} to find another squad.
      </p>
    </main>
  );
}
