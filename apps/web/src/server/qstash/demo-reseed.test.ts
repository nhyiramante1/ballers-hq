import { describe, expect, it, vi } from "vitest";

import { nextDemoKickoff } from "../demo-match/config";
import { DEMO_RESEED_CRON, ensureDemoReseedSchedule } from "./service";
import type { QStashClient } from "./client";

const DESTINATION = "https://ball.example/api/webhooks/qstash/demo-reseed";

const client = (schedules: { scheduleId: string; cron: string; destination: string }[]) => ({
  listSchedules: vi.fn<QStashClient["listSchedules"]>().mockResolvedValue(schedules),
  createSchedule: vi.fn<QStashClient["createSchedule"]>().mockResolvedValue("scd_new"),
});

describe("ensureDemoReseedSchedule", () => {
  it("registers the schedule when none exists", async () => {
    const qstash = client([]);

    await expect(ensureDemoReseedSchedule(qstash, DESTINATION)).resolves.toEqual({
      state: "created",
      scheduleId: "scd_new",
    });
    expect(qstash.createSchedule).toHaveBeenCalledWith(
      expect.objectContaining({ destination: DESTINATION, cron: DEMO_RESEED_CRON }),
    );
  });

  /**
   * The reason this function exists at all. The schedules API has no deduplication id, so
   * running the registration script twice would create a second schedule and the demo
   * match would be rolled forward by two jobs — the second of which nobody would remember
   * making. Re-running an idempotent setup script is a normal thing to do.
   */
  it("creates nothing when a schedule for the same destination is already registered", async () => {
    const qstash = client([
      { scheduleId: "scd_1", cron: DEMO_RESEED_CRON, destination: DESTINATION },
    ]);

    await expect(ensureDemoReseedSchedule(qstash, DESTINATION)).resolves.toEqual({
      state: "exists",
      scheduleId: "scd_1",
    });
    expect(qstash.createSchedule).not.toHaveBeenCalled();
  });

  it("ignores schedules registered against a different destination", async () => {
    const qstash = client([
      { scheduleId: "scd_other", cron: DEMO_RESEED_CRON, destination: "https://ball.example/other" },
    ]);

    await expect(ensureDemoReseedSchedule(qstash, DESTINATION)).resolves.toMatchObject({
      state: "created",
    });
  });

  /**
   * Reported rather than rewritten. Somebody may have adjusted the cron in the QStash
   * console deliberately, and a setup script that silently reverts that is worse than one
   * that says what it found.
   */
  it("reports a differing cron instead of silently rewriting it", async () => {
    const qstash = client([
      { scheduleId: "scd_1", cron: "0 9 * * *", destination: DESTINATION },
    ]);

    await expect(ensureDemoReseedSchedule(qstash, DESTINATION)).resolves.toEqual({
      state: "cron_differs",
      scheduleId: "scd_1",
      existingCron: "0 9 * * *",
    });
    expect(qstash.createSchedule).not.toHaveBeenCalled();
  });
});

describe("DEMO_RESEED_CRON", () => {
  /**
   * The timezone has to be inside the expression. QStash has no timezone header — the
   * documented mechanism is a `CRON_TZ=` prefix — so a bare `0 18 * * *` would run at
   * 18:00 UTC, which is 2pm in Detroit and *before* the demo match it is meant to roll
   * past. The job would fire while the match was still upcoming, do nothing useful, and
   * leave the button dead all evening.
   */
  it("carries the squad's timezone inside the expression, where QStash reads it", () => {
    expect(DEMO_RESEED_CRON).toMatch(/^CRON_TZ=America\/Detroit /);
  });

  it("fires after the demo match has finished, not during it", () => {
    // ["CRON_TZ=...", minute, hour, dayOfMonth, month, dayOfWeek]
    const [, , hour] = DEMO_RESEED_CRON.split(" ");
    // The demo kicks off at 16:00 local and runs 90 minutes, so it is over at 17:30.
    // Rolling it forward mid-match would move a match somebody is looking at.
    expect(Number(hour)).toBeGreaterThanOrEqual(18);
  });

  /**
   * Daily, and the idempotence is what makes that safe. Six runs a week change nothing,
   * which is the point: each one is another chance to recover from a delivery QStash could
   * not make, where a weekly cron would leave the landing page's primary CTA missing for a
   * full week on one failure.
   */
  it("runs every day, so a missed delivery has six chances to self-correct", () => {
    const fields = DEMO_RESEED_CRON.split(" ").slice(1);
    expect(fields.slice(2)).toEqual(["*", "*", "*"]);
  });

  it("is a no-op on the six days it is not needed", () => {
    // Sunday through Friday all name the same upcoming Saturday, so re-running only
    // rewrites the same instant. Only a run after Saturday 16:00 advances it.
    const sunday = new Date("2026-08-16T22:00:00.000Z");
    const friday = new Date("2026-08-21T22:00:00.000Z");
    expect(nextDemoKickoff(sunday).toISOString()).toBe(nextDemoKickoff(friday).toISOString());
  });
});
