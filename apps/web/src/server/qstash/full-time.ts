import { and, eq } from "drizzle-orm";
import { events, matches, type Db } from "@campus-ball/db";
import { OPEN_MATCH_CAP_MIN, matchScheduledEnd } from "@campus-ball/shared/match-rules";
import { ApiError } from "../errors";
import { endMatch } from "../match/full-time";
import { sendMatchNotification } from "../push/transactional";
import { bestEffortApnsSender } from "../push/runtime";
import { qstashCallbackUrl, type QStashClient } from "./client";

type Kind = "full_time_nudge" | "automatic_full_time";
export type FullTimeJob = { matchId: string; kind: Kind; scheduledFor: string };
export function parseFullTimeJob(body: string): FullTimeJob {
  let value: unknown;
  try { value = JSON.parse(body); }
  catch { throw new ApiError("validation_failed", "Invalid full-time job"); }
  if (!value || typeof value !== "object") throw new ApiError("validation_failed", "Invalid full-time job");
  const job = value as Partial<FullTimeJob>;
  if (typeof job.matchId !== "string" || !job.matchId ||
      (job.kind !== "full_time_nudge" && job.kind !== "automatic_full_time") ||
      typeof job.scheduledFor !== "string" || !Number.isFinite(Date.parse(job.scheduledFor))) {
    throw new ApiError("validation_failed", "Invalid full-time job");
  }
  return job as FullTimeJob;
}

export async function publishFullTimeJobs(client: Pick<QStashClient, "publish" | "cancel">, args: {
  matchId: string; kickoffAt: Date; deduplicationSuffix?: string;
}) {
  const cap = matchScheduledEnd(args.kickoffAt, OPEN_MATCH_CAP_MIN);
  const schedule = [
    { kind: "full_time_nudge" as const, at: new Date(cap.getTime() - 15 * 60_000) },
    { kind: "automatic_full_time" as const, at: cap },
  ];
  const scheduled: Array<{ kind: Kind; messageId: string; notBefore: string }> = [];
  try {
    for (const { kind, at } of schedule) {
      const notBefore = at.toISOString();
      const messageId = await client.publish({
        destination: new URL("full-time", qstashCallbackUrl()).toString(),
        body: JSON.stringify({ matchId: args.matchId, kind, scheduledFor: notBefore }),
        notBefore: at, deduplicationId: `${args.matchId}_${kind}${args.deduplicationSuffix ? `_${args.deduplicationSuffix}` : ''}`,
      });
      scheduled.push({ kind, messageId, notBefore });
    }
    return scheduled;
  } catch (error) {
    await Promise.allSettled(scheduled.map(job => client.cancel(job.messageId)));
    throw error;
  }
}

export async function handleFullTimeJob(db: Db, client: QStashClient | null, job: FullTimeJob, now = new Date()) {
  // The same match row lock serializes warning claims with cancellation and manual Full time.
  const claim = await db.transaction(async tx => {
    const [match] = await tx.select().from(matches).where(eq(matches.id, job.matchId)).for("update");
    if (!match) throw new ApiError("not_found", "Match not found");
    const cap = matchScheduledEnd(match.kickoffAt, OPEN_MATCH_CAP_MIN);
    const expected = job.kind === "automatic_full_time" ? cap : new Date(cap.getTime() - 15 * 60_000);
    if (match.durationMin !== OPEN_MATCH_CAP_MIN || job.scheduledFor !== expected.toISOString() ||
        match.cancelledAt !== null || match.status === "draft" || match.ratingsRevealedAt !== null ||
        (job.kind === "full_time_nudge" && match.endedAt !== null)) return null;
    if (now < expected) throw new ApiError("rsvp_closed", "Full-time job is not due");
    if (job.kind === "full_time_nudge") {
      if (now >= cap) return null;
      const [prior] = await tx.select({ id: events.id }).from(events).where(and(
        eq(events.matchId, match.id), eq(events.kind, "match.full_time_nudged"),
      ));
      if (prior) return null;
      await tx.insert(events).values({ kind: "match.full_time_nudged", matchId: match.id });
    }
    return { hostId: match.hostId, slug: match.slug };
  });
  if (!claim) return { status: "skipped" };
  if (job.kind === "automatic_full_time") {
    const status = await endMatch(db, client, { matchId: job.matchId, actorId: claim.hostId, now, automatic: true });
    return { status };
  }
  const push = await sendMatchNotification(db, bestEffortApnsSender(), [claim.hostId], {
    title: "Still playing? End the match",
    body: "Press Full time when play ends. This match will close automatically in 15 minutes.",
    slug: claim.slug,
  }, { category: "match_calls", matchId: job.matchId });
  return { status: "nudged", push };
}
