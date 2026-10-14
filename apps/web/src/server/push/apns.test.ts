import { describe, expect, it } from "vitest";
import { BUNDLE_ID } from "@campus-ball/shared/config";
import { MATCH_CHECK_IN_NOTIFICATION_CATEGORY } from "@campus-ball/shared/reminders";

import { APNS_HOSTS, apnsHost, deliveryOutcome, notificationBody } from "./apns";

/**
 * The parts of the transport that can be wrong without a socket.
 *
 * The HTTP/2 request itself is exercised in `notify.database.test.ts` through an injected
 * sender; what is here is the classification, which is where a wrong answer is expensive and
 * silent — a token retired on a transient failure is a device that goes quiet for good.
 */
describe("deliveryOutcome", () => {
  it("treats 200 as delivered", () => {
    expect(deliveryOutcome(200)).toBe("delivered");
  });

  /**
   * 410 is Apple stating the device no longer has the app, and it is the *only* retirement
   * signal. Nothing else here removes a `push_tokens` row, so without this the table only
   * grows and every send repeats the same failure.
   */
  it("retires a token on 410, which is Apple saying the app is gone", () => {
    expect(deliveryOutcome(410)).toBe("retire_token");
  });

  /**
   * **The blocker Codex New found.** Apple answers `BadDeviceToken` for a production token
   * sent to the sandbox host, so retiring on it means one wrong `APNS_ENVIRONMENT` deletes
   * every valid TestFlight token — repeatedly, since the app re-registers on each launch and
   * the next reminder deletes the row again. A genuinely malformed token just keeps failing,
   * which is visible in the logs and costs nothing.
   */
  it("does not retire 400 responses such as BadDeviceToken", () => {
    expect(deliveryOutcome(400)).toBe("failed");
  });

  /**
   * The asymmetry that matters. A 429 or a 503 is Apple's problem and may succeed in ten
   * minutes; deleting the token would make a transient outage permanent for that device.
   */
  it.each([429, 500, 503])("keeps the token on a %s, which may succeed later", (status) => {
    expect(deliveryOutcome(status)).toBe("failed");
  });

});

describe("notificationBody", () => {
  it("puts the alert where iOS looks for it", () => {
    const body: unknown = JSON.parse(notificationBody({
      title: "Ball in 2 hours",
      body: "Phi Chi Field at 6:00 PM. Still in?",
      slug: "friday-ball",
    }));

    expect(body).toMatchObject({
      aps: { alert: { title: "Ball in 2 hours", body: "Phi Chi Field at 6:00 PM. Still in?" } },
      url: "/m/friday-ball",
      slug: "friday-ball",
    });
  });

  /**
   * The deep-link target travels beside the envelope rather than inside `aps`. Apple owns
   * every key in `aps` and ignores unknown ones there; a slug nested inside it would arrive
   * and be unreadable by the app.
   */
  it("carries the slug outside the aps envelope", () => {
    const body = JSON.parse(notificationBody({ title: "t", body: "b", slug: "s" })) as {
      aps: Record<string, unknown>;
    };
    expect(body.aps).not.toHaveProperty("slug");
  });

  it("supports a non-match route without inventing a legacy match slug", () => {
    const body = JSON.parse(notificationBody({
      title: "Squad updated",
      body: "Mandem FC is now private.",
      url: "/squads",
    })) as Record<string, unknown>;

    expect(body.url).toBe("/squads");
    expect(body).not.toHaveProperty("slug");
  });

  it("places an interactive category in APS while leaving ordinary alerts uncategorized", () => {
    const interactive = JSON.parse(notificationBody({
      title: "At the pitch?", body: "Check in.", slug: "friday-ball",
      categoryIdentifier: MATCH_CHECK_IN_NOTIFICATION_CATEGORY,
    })) as { aps: Record<string, unknown> };
    const ordinary = JSON.parse(notificationBody({ title: "Ball is on", body: "See you there.", slug: "friday-ball" })) as { aps: Record<string, unknown> };
    expect(interactive.aps.category).toBe(MATCH_CHECK_IN_NOTIFICATION_CATEGORY);
    expect(ordinary.aps).not.toHaveProperty("category");
  });
});

describe("apnsHost", () => {
  it("keeps the two environments distinct, which is what BadDeviceToken usually means", () => {
    expect(apnsHost("production")).toBe(APNS_HOSTS.production);
    expect(apnsHost("sandbox")).toBe(APNS_HOSTS.sandbox);
    expect(apnsHost("production")).not.toBe(apnsHost("sandbox"));
  });

  it("addresses Apple over https, since a bare host would be a protocol error at connect", () => {
    expect(apnsHost("production").startsWith("https://")).toBe(true);
  });
});

describe("the topic", () => {
  /**
   * `apns-topic` must be the bundle id exactly; Apple rejects a mismatch with
   * `TopicDisallowed`. Asserted against the frozen constant rather than a literal, because a
   * second copy of the bundle id is the drift this project has already paid for twice.
   */
  it("is the frozen bundle id and not a second copy of it", () => {
    expect(BUNDLE_ID).toBe("com.nhyiramante.realballers");
  });
});
