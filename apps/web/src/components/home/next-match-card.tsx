import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Panel, StatusPill, Stat } from "@/components/ui/surfaces";
import { SlotMeter } from "@/components/public-match/slot-meter";
import { formatKickoff, thresholdSlots } from "@/view-models/public-match";
import { homeCounts, viewerRsvpCopy, type HomeMatch } from "@/view-models/home";

/**
 * The match you are in, rendered as the thing the page is about.
 *
 * Everything else on this screen is secondary to this card, so it gets the accent rule,
 * the large confirmed figure and the slot meter — the same grammar CV-1 established on
 * the public page, where the meter exists so a count can be *counted* rather than
 * believed. The reader is a member here rather than a stranger, but the reason the
 * number has to be checkable does not change with the audience.
 *
 * Your own RSVP is stated in words next to the status pill rather than encoded in the
 * pill's colour: status and commitment are two different facts, and DESIGN_DIRECTION
 * binds this screen not to carry either by colour alone.
 */
export function NextMatchCard({ match }: { match: HomeMatch }) {
  const counts = homeCounts(match);
  const slots = thresholdSlots(match);

  return (
    <Panel accent className="p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="label-caps">Your next ball</span>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {match.venue.name}
          </h2>
          <p className="text-sm text-foreground-muted">
            {formatKickoff(match.kickoffAt)} · {match.durationMin} minutes
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <StatusPill status={match.status} />
          <span className="text-sm font-semibold text-foreground">
            {viewerRsvpCopy(match.viewerRsvp)}
          </span>
        </div>
      </div>

      <div className="mt-7 flex flex-wrap items-end gap-10 sm:gap-14">
        <Stat value={counts.confirmed} label="Confirmed" emphasis tone="primary" />
        {counts.likely ? (
          <Stat value={counts.likely} label="Likely to show" tone="muted" />
        ) : null}
        {/* Never folded into the confirmed figure — an unapproved guest is not a place filled. */}
        {counts.guests ? (
          <Stat value={counts.guests} label="Guests pending" tone="muted" />
        ) : null}
      </div>

      {slots.total > 0 ? (
        <div className="mt-7">
          <SlotMeter
            filled={slots.filled}
            total={slots.total}
            surplus={slots.surplus}
            tone={match.status === "at_risk" ? "warning" : "primary"}
          />
        </div>
      ) : null}

      <div className="mt-7 border-t border-divider pt-5">
        <Link href={`/m/${match.slug}`}>
          <Button size="lg">See the match</Button>
        </Link>
      </div>
    </Panel>
  );
}
