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
 * **Where "call a ball" goes when it exists.** A control that changes what the screen is
 * *about* must not sit in a group with controls acting on the screen's subject. On web the
 * question is currently moot in the most literal way — there is no create route, so there
 * is no such control on this page — but the placement is settled so nobody has to
 * rediscover it.
 *
 * It belongs beside the heading above, not after the sections. Mobile tried below-
 * everything first (`5270acb`) and replaced it (`e00a662`) for a reason that carries
 * straight over: **a control at the end of the page moves as the content above it grows,
 * so its position quietly encodes how many matches you happen to have.** Beside the title
 * it is in the same place in every state, and it is permanently outside the subject's
 * action stack rather than merely below it.
 *
 * Rendered only when `next` exists; `FirstBallPanel` keeps its own action when it does not,
 * and that is not redundancy to tidy up later. Whatever the corner control ends up saying,
 * it is secondary by construction, and the empty state is the first screen a new account
 * sees. Mobile is worth copying on the wording too: a bare `+` said something would be
 * created without saying what, and beside a title about the *next* ball the noun a reader
 * supplies is the wrong one — so it reads "new" rather than repeating the title's own word
 * (`31868f6`). The distinction to carry is new versus next.
 *
 * Deliberately not stubbed in. A disabled or dead control parked "ready" for a route that
 * may never be built is the failure this page's own docblock opens by warning against.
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
      {/* Kept to one quiet line rather than a headline greeting. The reader came for an
          answer, and a large "Evening, Marcus" would push that answer down the page to
          say something they already know. No time-of-day word either: it would be a
          guess about the reader's clock and wrong for a chunk of the day. */}
      <h1 className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">
        {displayName}&rsquo;s ball
      </h1>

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
