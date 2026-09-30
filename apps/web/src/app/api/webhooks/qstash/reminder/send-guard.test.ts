import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The `due`-only guard, which is the line standing between this product and notifying a
 * squad four times.
 *
 * **Reminders publish with `Upstash-Retries: 3`**, so a webhook that times out is delivered
 * again with the same body. `recordReminderDue` answers `duplicate` for those, and CB-14's
 * whole reason for splitting that answer was a sender on the end of it. Nothing tested the
 * caller actually respecting the split — the classification had tests, the *use* of it did
 * not, which is the shape that let `removePlayer` ship without a waitlist promotion.
 *
 * Mocked at the module boundary rather than run against a database: what is being asserted
 * is which branch the route takes, and a real database would add setup that can fail for
 * reasons unrelated to the claim.
 */
const recordReminderDue = vi.fn();
const sendReminderPush = vi.fn();
const adjudicateNoShows = vi.fn();
const apnsSender = vi.fn();
const scheduleRatingReveal = vi.fn();
const recordReminderDeliveryEvent = vi.fn();

vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
// Returns the raw body text, not a parsed object: `parseReminderBody` does the parsing, and
// handing it an object makes every case fail as `validation_failed` — which is exactly what
// the first version of this file did.
vi.mock("@/server/qstash/webhook", () => ({
  verifiedQStashBody: (request: Request) => request.text(),
}));
vi.mock("@/server/qstash/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/qstash/service")>()),
  recordReminderDue: (...args: unknown[]) => recordReminderDue(...args),
  scheduleRatingReveal: (...args: unknown[]) => scheduleRatingReveal(...args),
}));
vi.mock("@/server/qstash/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/qstash/client")>()),
  qstashClientFromEnv: () => ({ publish: vi.fn() }),
}));
vi.mock("@/server/push/notify", () => ({
  sendReminderPush: (...args: unknown[]) => sendReminderPush(...args),
  recordReminderDeliveryEvent: (...args: unknown[]) => recordReminderDeliveryEvent(...args),
  isReminderMatchState: (status: string) => ["filling", "locked", "at_risk", "live"].includes(status),
  failedReminderPushResult: () => ({
    recipients: 0, sent: 0, failed: 1, retired: 0, outcome: "failed", failureReasons: [],
  }),
  // Real behaviour, not a stub: the route asks this before writing the due marker, and a
  // stub that always answered true would hide the attendance_close exemption.
  sendsPush: (kind: string) => kind !== "attendance_close",
}));
vi.mock("@/server/push/runtime", () => ({ apnsSender: () => apnsSender() }));
vi.mock("@/server/match/attendance", () => ({
  adjudicateNoShows: (...args: unknown[]) => adjudicateNoShows(...args),
}));

const { POST } = await import("./route");

function delivery(kind = "reconfirm_2h") {
  return new Request("https://ball.example/api/webhooks/qstash/reminder", {
    method: "POST",
    body: JSON.stringify({ matchId: "10000000-0000-4000-8000-000000000001", kind }),
  });
}

describe("the reminder send guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sendReminderPush.mockResolvedValue({
      recipients: 1,
      sent: 1,
      failed: 0,
      retired: 0,
      outcome: "delivered",
      failureReasons: [],
    });
    apnsSender.mockReturnValue(() => Promise.resolve([]));
    scheduleRatingReveal.mockResolvedValue("scheduled");
    recordReminderDeliveryEvent.mockResolvedValue(undefined);
  });

  it("sends on a first delivery", async () => {
    recordReminderDue.mockResolvedValue({ disposition: "due", status: "locked" });

    const response = await POST(delivery());

    expect(response.status).toBe(200);
    expect(sendReminderPush).toHaveBeenCalledTimes(1);
    expect(recordReminderDeliveryEvent).toHaveBeenCalledTimes(1);
  });

  it("forwards the claimed match state to both delivery and its audit", async () => {
    recordReminderDue.mockResolvedValue({
      disposition: "due",
      status: "filling",
      confirmed: 6,
      minPlayers: 10,
    });

    await POST(delivery("final_20m"));

    expect(sendReminderPush).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ kind: "final_20m", status: "filling" }),
    );
    expect(recordReminderDeliveryEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        kind: "final_20m",
        status: "filling",
        confirmed: 6,
        minPlayers: 10,
      }),
    );
  });

  /**
   * The failure this exists to prevent, stated as the test: a QStash retry must not put a
   * second "your ball is in 2 hours" on every confirmed player's lock screen.
   */
  it("sends nothing on a retry of a reminder already delivered", async () => {
    recordReminderDue.mockResolvedValue({ disposition: "duplicate", status: "locked" });

    const response = await POST(delivery());

    expect(await response.json()).toMatchObject({ status: "duplicate", push: null });
    expect(sendReminderPush).not.toHaveBeenCalled();
    expect(recordReminderDeliveryEvent).not.toHaveBeenCalled();
  });

  it("does not double-send a retried check-in nudge", async () => {
    recordReminderDue.mockResolvedValue({ disposition: "duplicate", status: "live" });

    const response = await POST(delivery("checkin_nudge"));

    expect(await response.json()).toMatchObject({ status: "duplicate", push: null });
    expect(sendReminderPush).not.toHaveBeenCalled();
    expect(recordReminderDeliveryEvent).not.toHaveBeenCalled();
  });

  it("sends nothing for a match the reminder no longer applies to", async () => {
    recordReminderDue.mockResolvedValue({ disposition: "skipped", status: "cancelled" });

    await POST(delivery());

    expect(sendReminderPush).not.toHaveBeenCalled();
    expect(recordReminderDeliveryEvent).not.toHaveBeenCalled();
  });

  it.each(["due", "duplicate"])(
    "schedules the rating reveal on an attendance-close %s delivery",
    async (status) => {
      recordReminderDue.mockResolvedValue({ disposition: status, status: "completed" });

      await POST(delivery("attendance_close"));

      expect(scheduleRatingReveal).toHaveBeenCalledTimes(1);
    },
  );

  it("does not schedule a reveal when attendance close is skipped", async () => {
    recordReminderDue.mockResolvedValue({ disposition: "skipped", status: "cancelled" });

    await POST(delivery("attendance_close"));

    expect(scheduleRatingReveal).not.toHaveBeenCalled();
  });

  /**
   * A deploy without APNs credentials must be distinguishable from one that reached nobody.
   * `push: null` says "not configured"; `push: { sent: 0 }` says "configured and nobody was
   * reachable". Collapsing the two is how a broken production deploy looks healthy.
   */
  it("reports null rather than a zero count when APNs is not configured", async () => {
    recordReminderDue.mockResolvedValue({ disposition: "due", status: "locked" });
    apnsSender.mockReturnValue(null);

    const response = await POST(delivery());

    expect(await response.json()).toMatchObject({ status: "due", push: null });
    expect(sendReminderPush).not.toHaveBeenCalled();
    expect(recordReminderDeliveryEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: "locked", result: null }),
    );
  });

  it("contains and records a delivery failure after the due marker commits", async () => {
    recordReminderDue.mockResolvedValue({ disposition: "due", status: "at_risk" });
    sendReminderPush.mockRejectedValue(new Error("recipient query failed"));

    const response = await POST(delivery());

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: "due",
      push: { outcome: "failed", failed: 1 },
    });
    expect(recordReminderDeliveryEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: "at_risk", result: expect.objectContaining({ failed: 1 }) }),
    );
  });

  /**
   * **The second-round blocker: nothing durable may be written before the configuration is
   * known good.** `recordReminderDue` writes a `reminder.*.due` event, and anything that
   * throws after it turns QStash's retry into a `duplicate`, which deliberately sends
   * nothing — so one misspelled `APNS_ENVIRONMENT` cost the first reminder permanently while
   * returning a 500 that looked retryable. Codex New found it by making `apnsSender()` throw
   * and watching the due row land anyway.
   */
  it("writes no due marker when the APNs configuration is invalid", async () => {
    apnsSender.mockImplementation(() => {
      throw new Error("APNS_ENVIRONMENT must be \"sandbox\" or \"production\"");
    });

    const response = await POST(delivery());

    expect(response.status).toBe(500);
    // The whole point: the retry can still deliver, because nothing recorded that it had.
    expect(recordReminderDue).not.toHaveBeenCalled();
    expect(sendReminderPush).not.toHaveBeenCalled();
  });

  /**
   * The exemption that keeps the fix from causing its own outage. `attendance_close` sends no
   * push, and failing it on a push misconfiguration would block adjudication — the one durable
   * thing that reminder exists to do.
   */
  it("still adjudicates a close when APNs is misconfigured, since it sends no push", async () => {
    recordReminderDue.mockResolvedValue({ disposition: "due", status: "completed" });
    apnsSender.mockImplementation(() => {
      throw new Error("APNS_ENVIRONMENT must be \"sandbox\" or \"production\"");
    });

    const response = await POST(delivery("attendance_close"));

    expect(response.status).toBe(200);
    expect(adjudicateNoShows).toHaveBeenCalledTimes(1);
  });

  it("still adjudicates attendance on a due close, alongside the send decision", async () => {
    recordReminderDue.mockResolvedValue({ disposition: "due", status: "completed" });

    await POST(delivery("attendance_close"));

    expect(adjudicateNoShows).toHaveBeenCalledTimes(1);
  });
});
