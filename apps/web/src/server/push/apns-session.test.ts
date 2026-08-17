import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApnsSender } from "./apns";

/**
 * The connection-level failure path — the third blocker Codex New raised.
 *
 * `requestOne` already handled per-stream errors, but a failure on the **session** (refused
 * connection, DNS, TLS) emits on a different emitter, and an unhandled `error` on an
 * EventEmitter takes the process down. On a webhook that kills the invocation *after*
 * `recordReminderDue` has committed, so the QStash retry answers `duplicate` and the fan-out
 * is gone for good.
 *
 * **Tested against a closed port rather than a mock of `node:http2`.** Mocking the module
 * would assert that this code calls a function I also wrote the behaviour of; a refused
 * connection produces the real `ECONNREFUSED` on the real emitter, which is the thing that
 * crashed. That is the same argument the pglite harness makes against a hand-written fake
 * `Db`.
 */
describe("a session that cannot connect", () => {
  let port: number;
  let server: Server;

  beforeAll(async () => {
    // Bind, read the port, then close it — a port nothing is listening on, chosen by the OS
    // rather than guessed, so this cannot collide with a real service on a dev machine.
    server = createServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    port = typeof address === "object" && address ? address.port : 0;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  afterAll(() => {
    server.close();
  });

  it("settles every device as failed instead of taking down the invocation", async () => {
    const send = createApnsSender({
      tokenProvider: () => "provider-token",
      environment: "sandbox",
      // A port nothing is listening on, so `connect` produces a real ECONNREFUSED on the
      // real session emitter — the event that used to be unhandled.
      host: `http://127.0.0.1:${port}`,
    });

    const results = await send(["device-one", "device-two"], {
      title: "t", body: "b", slug: "s",
    });

    // The claim: it resolves rather than throwing or exiting the process, and nothing is
    // retired — these devices were never judged by Apple at all.
    expect(results).toHaveLength(2);
    expect(results.every((result) => result.outcome === "failed")).toBe(true);
    expect(results.some((result) => result.outcome === "retire_token")).toBe(false);
  });
});
