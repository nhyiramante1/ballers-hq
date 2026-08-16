import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FirstBallPanel } from "@/components/home/first-ball-panel";
import { MatchRow } from "@/components/home/match-row";
import { NextMatchCard } from "@/components/home/next-match-card";
import { homeSections, isFirstBallState, type HomeMatch } from "@/view-models/home";

/**
 * What you see once you are signed in.
 *
 * Ordered by the one question a member opens this with — *is there a ball on* — so the
 * match you are already in leads, what you could join follows, and the first-ball panel
 * is what remains when neither exists. The signed-out marketing page still pitches the
 * product to a stranger; there is no reason to pitch it to someone already inside it.
 *
 * **"New ball" sits beside the heading, and the placement was settled before the route
 * existed.** A control that changes what the screen is *about* must not sit in a group with
 * controls acting on the screen's subject. Mobile tried below-everything first (`5270acb`)
 * and replaced it (`e00a662`) for a reason that carries straight over: a control at the end
 * of the page moves as the content above it grows, so its position quietly encodes how many
 * matches you happen to have. Beside the title it is in the same place in every state.
 *
 * Rendered only when `next` exists. `FirstBallPanel` carries the full labelled action when
 * it does not, and that is not redundancy to tidy up: a corner control is secondary by
 * construction, and the empty state is the first screen a new account sees.
 *
 * The wording follows mobile's second pass (`31868f6`): "new", not "call" and not "ball"
 * alone. Beside a heading about your *next* ball, a control that only says "ball" — or a
 * bare `+` — makes the reader supply the wrong noun. The distinction to carry is new
 * versus next.
 */
export function SignedInHome({
  displayName,
  matches,
}: {
  displayName: string;
  matches: readonly HomeMatch[];
}) {
  const sections = homeSections(matches);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-6 pb-24 pt-10 sm:pt-14">
      <div className="flex items-center justify-between gap-4">
        {/* Kept to one quiet line rather than a headline greeting. The reader came for an
            answer, and a large "Evening, Marcus" would push that answer down the page to
            say something they already know. No time-of-day word either: it would be a
            guess about the reader's clock and wrong for a chunk of the day. */}
        <h1 className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">
          {displayName}&rsquo;s ball
        </h1>
        {/* Shown whenever `FirstBallPanel` is not, rather than only when you already have a
            next ball. The docblock above says the corner control and the panel are two
            presentations of one action, and that the panel carries it in the empty state —
            but the two conditions were `next` and `next === null && joinable.length === 0`,
            which leaves a hole: **in nothing yourself, somebody else's ball open.** Neither
            rendered, so the screen offered no way to call one.

            That is not an edge case. It is what every account except the first host sees on
            the day they join, and the owner hit it on a real second account. */}
        {!isFirstBallState(sections) ? (
          <Link href="/create">
            <Button variant="secondary" size="sm">
              New ball
            </Button>
          </Link>
        ) : null}
      </div>

      {sections.next ? (
        <NextMatchCard match={sections.next} />
      ) : isFirstBallState(sections) ? (
        <FirstBallPanel />
      ) : null}

      {sections.joinable.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold tracking-tight">
            {/* Named as a question you have not answered rather than a neutral list
                heading: these are open asks, and the count is the point. */}
            {sections.joinable.length === 1
              ? "One ball you haven't answered"
              : `${sections.joinable.length} balls you haven't answered`}
          </h2>
          <div className="flex flex-col gap-3">
            {sections.joinable.map((match) => (
              <MatchRow key={match.id} match={match} />
            ))}
          </div>
        </section>
      ) : null}

      {sections.alsoYours.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold tracking-tight">Also on your list</h2>
          <div className="flex flex-col gap-3">
            {sections.alsoYours.map((match) => (
              <MatchRow key={match.id} match={match} showAnswer />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
