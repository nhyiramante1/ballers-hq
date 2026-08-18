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
  matches,
}: {
  matches: readonly HomeMatch[];
}) {
  const sections = homeSections(matches);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-6 pb-24 pt-10 sm:pt-14">
      <div className="flex items-center justify-between gap-4">
        {/* "Dashboard", not "{name}'s ball". The possessive was the problem: this is the
            home screen rather than a ball, and usually not theirs — it rendered as
            JACKSON STORM'S BALL, which reads as a claim about a match that may not exist.
            A plain label needs no name, because being signed in already supplies it.

            Promoted from a small muted all-caps tag to an actual heading, which is what it
            always was. **The old comment's argument survives and is why this stays
            compact**: the reader came for an answer, and a headline greeting would push
            that answer down the page to say something they already know. A label is not a
            greeting, so it can be a heading without reintroducing that — but it does not
            get to become a hero either. */}
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Dashboard</h1>
        {/* Shown whenever `FirstBallPanel` is not, rather than only when you already have a
            next ball. The docblock above says the corner control and the panel are two
            presentations of one action, and that the panel carries it in the empty state —
            but the two conditions were `next` and `next === null && joinable.length === 0`,
            which leaves a hole: **in nothing yourself, somebody else's ball open.** Neither
            rendered, so the screen offered no way to call one.

            That is not an edge case. It is what every account except the first host sees on
            the day they join, and the owner hit it on a real second account. */}
        {/*
          CV-68. **Unconditional, unlike "New ball" beside it.** The squads page was merged
          blocked because nothing in the app linked to it — reachable by typing the URL and by
          nothing else, which is CV-72's shape one branch later.

          Not gated on `isFirstBallState`: somebody in no squad at all is exactly who needs this,
          and that is the state the gate would hide it in. "New ball" can be conditional because
          `FirstBallPanel` carries the same action in the empty state; squads has no second home.
        */}
        <Link href="/squads">
          <Button variant="secondary" size="sm">
            Squads
          </Button>
        </Link>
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

      {sections.upcoming.length > 0 ? (
        <section className="flex flex-col gap-4">
          {/* One list, and the rename is the bug fix rather than a relabel. The old
              headings were "N balls you haven't answered" over `joinable` and "Also on
              your list" over `alsoYours` — between them they had no home for a match
              answered `out`, so answering out deleted the only route back to a match the
              server would still let you rejoin. A heading that describes *time* rather
              than *your answer* cannot drop a match on the floor, because every upcoming
              match is upcoming whatever you said. */}
          <h2 className="text-lg font-semibold tracking-tight">Upcoming matches</h2>
          <div className="flex flex-col gap-3">
            {sections.upcoming.map((match) => (
              <MatchRow key={match.id} match={match} />
            ))}
          </div>
        </section>
      ) : null}

      {sections.recent.length > 0 ? (
        <section className="flex flex-col gap-4">
          {/* CV-52. Last, and below the upcoming list, because it answers a question nobody
              opened this screen to ask. Home exists to say whether there is a ball on; this
              says what happened at the last one. Putting it above anything upcoming would
              answer the second question first.

              It is here at all because without it a finished match left the product. Home is
              the only list surface in either app, so the only way back to a played match was a
              share link somebody still had — which is where CV-35's vouching correction lived,
              and where CV-37's rating screen would have shipped. */}
          <h2 className="text-lg font-semibold tracking-tight">Recent</h2>
          <div className="flex flex-col gap-3">
            {sections.recent.map((match) => (
              <MatchRow key={match.id} match={match} />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
