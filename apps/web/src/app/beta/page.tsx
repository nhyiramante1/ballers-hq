import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME, APP_TAGLINE } from "@campus-ball/shared/config";
import { BallMark } from "@/components/brand/ball-mark";
import { PitchBackdrop } from "@/components/brand/pitch-backdrop";
import { Panel } from "@/components/ui/surfaces";

export const metadata: Metadata = {
  title: `Be a tester — ${APP_NAME}`,
  description:
    "What this app is, what testing it involves, and what is not finished yet.",
};

/**
 * The page you send somebody when you ask them to test — CV-53.
 *
 * **A page rather than a dropdown, because the requirement was a link.** The owner asked for
 * something shareable: a disclosure you can put in a message before someone agrees, so they
 * arrive at the TestFlight invite already knowing what they said yes to.
 *
 * **Deliberately not the landing page.** `/` sells the product to a stranger who might use it.
 * This is for somebody being asked a favour by a friend, which is a different conversation: it
 * has to say what is expected of them, what the app records about them, and what is broken.
 *
 * ## Two things here that marketing pages usually omit, on purpose
 *
 * **What it tracks.** The app records whether you turned up and shows your squad a reliability
 * badge. That is the mechanism the whole product rests on, and it is a thing a person should
 * be told *before* they join rather than discover when a badge appears next to their name.
 * Burying it would also undercut the pitch — an app whose claim is "the information here is
 * true" cannot be coy about the information it collects.
 *
 * **What is not finished.** Listed plainly, because a tester who hits a known gap and was not
 * warned reports it as a bug and loses trust; one who was warned reports it as confirmation.
 *
 * ## The known-gaps list will go stale, so it is dated
 *
 * It names things that are actively being built, and a page still claiming push does not work
 * after push works is worse than no page. **The date is rendered next to it** so a reader can
 * see how old the claim is, and `WORKPLAN.md` carries a row to revisit it. That is a weaker
 * guarantee than a generated list and an honest one; generating it from the register would
 * mean publishing internal row names to people outside the project.
 */
export default function BetaPage() {
  return (
    <div className="relative flex flex-1 flex-col">
      <PitchBackdrop className="pointer-events-none fixed inset-0 -z-10 h-full w-full text-[color:var(--line)] opacity-[0.55]" />

      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5">
          <BallMark size={26} className="text-primary" />
          <span className="text-sm font-bold uppercase tracking-[0.2em]">{APP_NAME}</span>
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-12 px-6 pb-24 pt-4">
        <section className="flex flex-col gap-5">
          <p className="label-caps">You have been asked to test this</p>
          <h1 className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            {APP_TAGLINE}
          </h1>
          <p className="text-lg leading-relaxed text-foreground-muted">
            {APP_NAME} is a small app for calling ball with the same group of people. Someone
            calls a game, everyone answers, and the app tells you the truth about whether it is
            actually happening.
          </p>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold tracking-tight">The problem it exists for</h2>
          <p className="leading-relaxed text-foreground-muted">
            Ball gets called in the group chat. A few people say maybe. Nobody commits, because
            nobody can tell whether anyone else will — and the game dies even though enough
            people wanted to play. That is the whole thing this is trying to fix.
          </p>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="flex list-decimal flex-col gap-3 pl-5 leading-relaxed text-foreground-muted">
            <li>
              Someone calls a ball — where, when, and how many people it takes to be worth it.
            </li>
            <li>
              You answer <strong className="text-foreground">in</strong>,{" "}
              <strong className="text-foreground">in if it locks</strong>, or{" "}
              <strong className="text-foreground">out</strong>.{" "}
              <em>In if it locks</em> counts exactly as much as <em>in</em> — that is the point.
              You are never committing to be the only one who turns up.
            </li>
            <li>
              Once enough people are in, the match <strong className="text-foreground">locks</strong>{" "}
              and everybody is told the game is on. Before that, nothing is promised.
            </li>
            <li>
              You get reminded before kickoff, and check in when you arrive at the pitch.
            </li>
          </ol>
          <p className="leading-relaxed text-foreground-muted">
            Numbers are never rounded up in your favour. Someone who tapped in from a shared
            link but has not been approved is shown separately and never folded into the count —
            because a number you would act on has to be one you can trust.
          </p>
        </section>

        <Panel accent className="flex flex-col gap-4 p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            What it records about you
          </h2>
          <p className="leading-relaxed text-foreground-muted">
            Worth knowing before you say yes, because it is the mechanism rather than a detail.
          </p>
          <ul className="flex list-disc flex-col gap-3 pl-5 leading-relaxed text-foreground-muted">
            <li>
              <strong className="text-foreground">Whether you turned up.</strong> Your squad
              sees a badge — always shows, usually shows — and a show rate. The reason “the
              match is on” means anything is that turning up is visible.
            </li>
            <li>
              <strong className="text-foreground">You can be marked absent automatically</strong>{" "}
              if you never check in. Anyone who was there can vouch for you to correct it, and
              that is the only way it gets corrected.
            </li>
            <li>
              <strong className="text-foreground">Dropping out is free</strong> until two hours
              before kickoff, and is always better than going quiet — it frees your place for
              whoever is waiting. Silence is what counts against you, not saying no.
            </li>
          </ul>
        </Panel>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold tracking-tight">What testing involves</h2>
          <ul className="flex list-disc flex-col gap-3 pl-5 leading-relaxed text-foreground-muted">
            <li>You install it through TestFlight — you will get an invite by email.</li>
            <li>
              <strong className="text-foreground">Use it for real games</strong> rather than
              poking around. The failures worth finding only appear when it actually matters
              whether the game happens.
            </li>
            <li>
              Tell me what is confusing, broken, or irritating — especially irritating. You can
              send feedback straight from TestFlight by taking a screenshot.
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold tracking-tight">What is not finished</h2>
          <p className="leading-relaxed text-foreground-muted">
            Listed so you do not waste time reporting things already known. Accurate as of{" "}
            <strong className="text-foreground">17 August 2026</strong> — if you are reading
            this much later, assume some of it is fixed.
          </p>
          <ul className="flex list-disc flex-col gap-3 pl-5 leading-relaxed text-foreground-muted">
            <li>
              <strong className="text-foreground">Reminders may not arrive.</strong> Push
              notifications are brand new and have never been proven on a real phone.
            </li>
            <li>
              <strong className="text-foreground">Ratings do nothing yet.</strong> Everyone sits
              at the same number and nothing moves it.
            </li>
            <li>
              <strong className="text-foreground">Teams does nothing yet.</strong> You can pick
              auto or draft when calling a ball and neither has been built.
            </li>
            <li>You cannot change your profile picture, and the app is dark mode only.</li>
          </ul>
          <p className="leading-relaxed text-foreground-muted">
            You will find things that are not on this list. That is what you are for.
          </p>
        </section>

        <p className="text-sm text-foreground-muted">
          Questions before you agree are welcome — better now than after you have installed it.
        </p>
      </main>
    </div>
  );
}
