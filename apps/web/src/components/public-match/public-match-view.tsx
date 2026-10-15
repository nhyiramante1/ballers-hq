import { APP_NAME } from "@campus-ball/shared/config";
import type { PublicMatch } from "@campus-ball/shared/contract";
import { publicMatchUrl } from "@campus-ball/shared/linking";
import { isFinished } from "@campus-ball/shared/match-rules";
import type { ReactNode } from "react";

import { PublicPlayerRow } from "./public-player-row";
import { PublicRoleRow } from "./public-role-row";
import { SlotMeter } from "./slot-meter";
import { Button } from "@/components/ui/button";
import { BallMark } from "@/components/brand/ball-mark";
import { PublicFooter } from "@/components/legal/public-footer";
import {
  formatKickoff,
  publicHeadline,
  publicRoleBlocker,
  publicRosters,
  thresholdSlots,
} from "@/view-models/public-match";

export function publicFinalResultCopy(match: PublicMatch): string | null {
  const result = match.result;
  if (!result) return null;
  const home = result.homeName ?? match.guestSquadChoices?.[0]?.name ?? "Home squad";
  const away = result.awayName ?? match.guestSquadChoices?.[1]?.name ?? "Away squad";
  if (result.forfeitedSide === "both") return "Both squads forfeited";
  if (result.forfeitedSide === "home") return `${away} won by walkover`;
  if (result.forfeitedSide === "away") return `${home} won by walkover`;
  if (result.homeScore !== null && result.awayScore !== null) {
    return `${home} ${result.homeScore}–${result.awayScore} ${away}`;
  }
  if (result.outcome === "draw") return "Draw";
  return result.outcome === "home_win" ? `${home} won` : `${away} won`;
}

/**
 * The cold-open surface.
 *
 * This is reached from a Snapchat link by people who may not have the app and may not
 * know what it is. It is not a dashboard for someone already invested — it is a poster.
 * So the order is the order a stranger's questions actually arrive in:
 *
 *   1. Is this happening?      → the headline, in words, at display size
 *   2. When and where?         → immediately under it
 *   3. Can I still get in?     → the slot meter; empty pips are the spaces left
 *   4. How do I?               → the action, before any scrolling
 *   5. Who else is coming?     → supporting evidence, below
 *
 * The previous version was a flat stack of equal-weight sections with the status in a
 * small pill and the action buried under the roster, which answered question 5 first
 * and question 1 barely at all.
 *
 * `guestAction` is a slot rather than an import so this component stays a server
 * component while the form inside it is a client one. It is not optional in spirit:
 * question 4 has two answers, and for most of this page's audience the app link is the
 * wrong one. Previously the guest form was appended *after* this component, which put
 * the only action a person without the app can take outside the `main` landmark
 * entirely — invisible to landmark navigation and dropped by reader modes.
 */
export function PublicMatchView({
  match,
  guestAction,
  inAppBrowser = false,
}: {
  match: PublicMatch;
  guestAction?: ReactNode;
  /**
   * Whether the request's user agent named a sandboxed in-app browser (Snapchat,
   * Instagram, TikTok, …) — computed from a header in the page component, since a server
   * component can read the request but this one takes a plain boolean so it stays
   * testable without constructing one. See `isInAppBrowser` for what this is answering.
   */
  inAppBrowser?: boolean;
}) {
  const rosters = publicRosters(match);
  /**
   * **CN-B1. A match that is over stops being described as one that still needs things.**
   *
   * `publicHeadline` already says *"Match finished"* and *"Match cancelled"* correctly, and
   * `page.tsx` already withholds the guest form — `acceptsGuestTapIn` refuses those statuses. The
   * action was gated and the **framing was not**, because nothing in this component read status:
   * a cancelled match whose ball was never claimed rendered *"ball required before lock"*, a
   * requirement in the present tense for an event that can never lock, directly beneath a
   * headline saying it was cancelled.
   *
   * **CV-84 settled this shape and fixed it on mobile.** This is the surface it never reached,
   * and the one where it matters most: a shared link outlives the match by design, so somebody
   * opens Saturday's link on Sunday and is told what it still needs.
   *
   * A finished roster follows the server's attendance projection. Before attendance is known,
   * its confirmed fallback remains labelled as confirmed rather than claiming everyone played.
   */
  const stillOpen = !isFinished(match.status);
  const finished = match.status === "completed" || match.status === "settled";
  const rosterLabel = finished ? match.rosterKind === "played" ? "Played" : "Confirmed" : "Coming";
  const blocker = stillOpen ? publicRoleBlocker(match) : null;
  const slots = thresholdSlots(match);
  const { headline, tone } = publicHeadline(match);
  const finalResult = publicFinalResultCopy(match);

  const headlineTone =
    tone === "primary"
      ? "text-primary"
      : tone === "warning"
        ? "text-warning"
        : "text-foreground";

  return (
    <>
      <main className="mx-auto flex w-full max-w-xl flex-col px-5 py-8 sm:px-8 sm:py-12">
      <div className="flex items-center gap-2">
        <BallMark size={18} className="text-primary" />
        <span className="label-caps">{APP_NAME}</span>
      </div>

      {/* Question 1 and 2. Status is the headline, in words — never colour alone. */}
      <h1
        className={`mt-7 text-balance text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl ${headlineTone}`}
      >
        {headline}
      </h1>
      <p className="mt-3 text-lg text-foreground">
        {match.venueName}
        <span className="text-foreground-muted"> · {match.venueArea}</span>
      </p>
      <p className="text-lg text-foreground-muted">
        {formatKickoff(match.kickoffAt, match.timezone)}
      </p>

      {finalResult ? (
        <section className="mt-6 rounded-xl border border-divider bg-panel-raised px-4 py-4">
          <h2 className="label-caps">Final result</h2>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{finalResult}</p>
        </section>
      ) : null}

      {/* Question 3 — and only while it is still a question. See `stillOpen`. */}
      {stillOpen ? (
      <div className="mt-8">
        <SlotMeter
          filled={slots.filled}
          total={slots.total}
          surplus={slots.surplus}
          tone={tone === "warning" ? "warning" : "primary"}
        />
      </div>
      ) : null}

      {/* The three numbers stay visually separate. Merging verified players, guests and
          a prediction into one figure is the specific dishonesty this product exists to
          avoid, so they never share a container. */}
      {finished ? (
        <p className="mt-5 text-lg text-foreground-muted">
          {rosters.verified.length} {match.rosterKind === "played" ? "played" : "confirmed"}
        </p>
      ) : (
      <dl className="mt-5 flex flex-wrap items-baseline gap-x-7 gap-y-2">
        <div className="flex items-baseline gap-2">
          <dd className="tabular font-mono text-3xl font-bold leading-none">
            {match.counts.confirmed}
          </dd>
          <dt className="label-caps">Confirmed</dt>
        </div>
        {match.counts.expectedTurnout !== null ? (
          <div className="flex items-baseline gap-2">
            <dd className="tabular font-mono text-xl font-semibold leading-none text-foreground-muted">
              ~{Math.round(match.counts.expectedTurnout)}
            </dd>
            <dt className="label-caps">Likely</dt>
          </div>
        ) : null}
        {match.counts.guestsPending > 0 ? (
          <div className="flex items-baseline gap-2">
            <dd className="tabular font-mono text-xl font-semibold leading-none text-foreground-muted">
              {match.counts.guestsPending}
            </dd>
            <dt className="label-caps">Guests pending</dt>
          </div>
        ) : null}
      </dl>
      )}

      {blocker ? (
        <p className="mt-6 rounded-xl border border-warning/50 bg-warning/10 px-4 py-3 text-sm font-semibold text-warning">
          {blocker}
        </p>
      ) : null}

      {/* Question 4 — above the fold, not after the roster. Two answers, because this
          page is opened by both kinds of reader: the app link for people who already
          have it, the guest form for the majority who do not. They sit together, since
          a visitor resolves "how do I get in" once rather than in two places. */}
      {/* CV-92. In a detected embedded browser, identify the working bottom-toolbar
          escape hatch before showing the universal-link button that the WebView may
          swallow. The button stays available for false-positive detection and for use
          after the page reaches the system browser. */}
      {inAppBrowser ? <InAppBrowserHandoff /> : null}
      <a href={publicMatchUrl(match.slug)} className={inAppBrowser ? "mt-3 block" : "mt-8 block"}>
        <Button
          size={inAppBrowser ? "md" : "lg"}
          variant={inAppBrowser ? "secondary" : "primary"}
          className="w-full"
        >
          Open in {APP_NAME}
        </Button>
      </a>
      <p className="mt-3 text-center text-sm leading-relaxed text-foreground-muted">
        {finished
          ? match.rosterKind === "played"
            ? "Everyone listed checked in at the pitch or was confirmed by the host."
            : "Attendance is still being confirmed. These players confirmed before the match."
          : "Pickup football at Calvin. Everyone counted above tapped in themselves. That’s the whole point."}
      </p>

      {guestAction}

      {/* Question 5 onward: evidence, deliberately below the decision. */}
      <section className="mt-12 flex flex-col gap-3 border-t border-divider pt-8">
        <h2 className="label-caps">{rosterLabel} · {rosters.verified.length}</h2>
        <ul className="flex flex-col">
          {rosters.verified.map((player, i) => (
            // Display names are not unique — two Kofis would collide on name alone.
            <PublicPlayerRow key={`${player.displayName}-${i}`} player={player} />
          ))}
        </ul>
      </section>

      {!finished && rosters.pendingGuests.length > 0 ? (
        <section className="mt-8 flex flex-col gap-3">
          <h2 className="label-caps">
            Guests · {rosters.pendingGuests.length} awaiting approval
          </h2>
          <p className="text-sm text-foreground-muted">
            Not counted as confirmed until the host approves them.
          </p>
          <ul className="flex flex-col">
            {rosters.pendingGuests.map((player, i) => (
              <PublicPlayerRow key={`${player.displayName}-${i}`} player={player} />
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-8 flex flex-col gap-3">
        <h2 className="label-caps">Kit</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {match.roles.map((role) => (
            <PublicRoleRow key={role.kind} role={role} />
          ))}
        </ul>
      </section>
      </main>
      <PublicFooter />
    </>
  );
}

function InAppBrowserHandoff() {
  return (
    <aside
      aria-label="Open this page in your browser"
      className="mt-8 rounded-2xl border-2 border-primary/70 bg-primary/10 px-4 py-4 shadow-[0_0_0_1px_rgba(115,220,132,0.12),0_12px_32px_rgba(0,0,0,0.2)]"
    >
      <div className="flex items-center justify-center gap-4">
        <span
          aria-hidden="true"
          data-handoff-icon="open-in-browser"
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary text-on-primary shadow-[0_0_0_5px_rgba(115,220,132,0.16)]"
        >
          <OpenInBrowserIcon />
        </span>
        <p className="max-w-56 text-left text-lg font-bold leading-tight text-foreground">
          Tap this icon at the bottom of your screen to open {APP_NAME}.
        </p>
      </div>
    </aside>
  );
}

function OpenInBrowserIcon() {
  return (
    <svg viewBox="0 0 32 32" className="h-9 w-9" fill="none" aria-hidden="true">
      <path
        d="M18 6h8v8M26 6 14.5 17.5"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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
