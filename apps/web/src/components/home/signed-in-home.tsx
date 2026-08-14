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
