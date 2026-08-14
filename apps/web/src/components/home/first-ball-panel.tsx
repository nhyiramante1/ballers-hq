import { Panel } from "@/components/ui/surfaces";

/**
 * No ball is called and none is open to you — the most important state this screen has,
 * because it is what a new account sees first and the product is worth nothing until
 * somebody calls a match.
 *
 * **There is no button here, and that is a finding rather than a design choice.** Calling
 * a ball exists only in the mobile app: the web routes are `/`, `/sign-in` and
 * `/m/[slug]`, and there is no create page — verified against current `main`, not assumed.
 * The API route (`POST /api/matches`) does exist, so the gap is the screen, not the
 * server. Until that page exists a "Call a ball" control would go nowhere, and this
 * file's sibling landing page opens by saying that a dead call-to-action is worse than no
 * button on a product whose whole pitch is that what it tells you is true. Raised on the
 * board; the button lands the day the route does, and this panel is written so that only
 * the last line changes.
 */
export function FirstBallPanel() {
  return (
    <Panel accent className="p-6 sm:p-8">
      <span className="label-caps">No ball called</span>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
        Nobody has called one yet
      </h2>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-foreground-muted">
        Not a quiet week — an empty board. A match exists once someone names a pitch and a
        time, and everyone else answers it. Until then there is nothing for anyone to
        commit to, which is the exact problem this is here to fix.
      </p>
      <p className="mt-5 border-t border-divider pt-5 text-sm leading-relaxed text-foreground-muted">
        <span className="font-semibold text-foreground">Call one in the app.</span>{" "}
        Pick the pitch, the time and how many you need — everyone gets asked at once, and
        this page fills in as they answer.
      </p>
    </Panel>
  );
}
