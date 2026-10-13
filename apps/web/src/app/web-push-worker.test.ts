import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

type WorkerEvent = { waitUntil: (promise: Promise<unknown>) => void; data?: { json(): unknown }; notification?: { close(): void; data?: { url?: string } } };

function workerHarness(clients: unknown[] = []) {
  const listeners: Record<string, (event: WorkerEvent) => void> = {};
  const showNotification = vi.fn(async () => undefined);
  const openWindow = vi.fn(async () => undefined);
  const self = {
    location: { origin: "https://ball.nhyiramante.com" },
    addEventListener: (name: string, listener: (event: WorkerEvent) => void) => { listeners[name] = listener; },
    registration: { showNotification },
    clients: { matchAll: vi.fn(async () => clients), openWindow },
  };
  const source = readFileSync("apps/mobile/public/service-worker.js", "utf8");
  runInNewContext(source, { self, URL, decodeURIComponent });
  return { source, listeners, showNotification, openWindow };
}

describe("the /app push-only service worker", () => {
  it("owns push and click events, never page traffic or caches", () => {
    const { source, listeners } = workerHarness();
    expect(Object.keys(listeners).sort()).toEqual(["notificationclick", "push"]);
    expect(source).not.toMatch(/addEventListener\s*\(\s*["']fetch/);
    expect(source).not.toMatch(/\bcaches\s*\./);
  });

  it("shows supplied copy and confines notification targets to /app", async () => {
    const { listeners, showNotification } = workerHarness();
    let work: Promise<unknown> | undefined;
    listeners.push({
      data: { json: () => ({ title: "Ball called", body: "Tonight", tag: "match-1", url: "/app/m/friday" }) },
      waitUntil: (promise) => { work = promise; },
    });
    await work;
    expect(showNotification).toHaveBeenCalledWith("Ball called", {
      body: "Tonight", tag: "match-1", data: { url: "/app/m/friday" },
    });

    listeners.push({
      data: { json: () => ({ url: "https://evil.example/app" }) },
      waitUntil: (promise) => { work = promise; },
    });
    await work;
    expect(showNotification).toHaveBeenLastCalledWith("Ballers HQ", expect.objectContaining({ data: { url: "/app" } }));

    listeners.push({
      data: { json: () => ({ url: "/app/%2Foutside" }) },
      waitUntil: (promise) => { work = promise; },
    });
    await work;
    expect(showNotification).toHaveBeenLastCalledWith("Ballers HQ", expect.objectContaining({ data: { url: "/app" } }));
  });

  it("reuses an app window and opens only the safe fallback otherwise", async () => {
    const navigate = vi.fn(async () => undefined);
    const focus = vi.fn(async () => undefined);
    const existing = { url: "https://ball.nhyiramante.com/app", navigate, focus };
    const { listeners, openWindow } = workerHarness([existing]);
    let work: Promise<unknown> | undefined;
    listeners.notificationclick({
      notification: { close: vi.fn(), data: { url: "/app/m/saturday" } },
      waitUntil: (promise) => { work = promise; },
    });
    await work;
    expect(navigate).toHaveBeenCalledWith("/app/m/saturday");
    expect(focus).toHaveBeenCalledOnce();
    expect(openWindow).not.toHaveBeenCalled();

    const fresh = workerHarness();
    fresh.listeners.notificationclick({
      notification: { close: vi.fn(), data: { url: "/outside" } },
      waitUntil: (promise) => { work = promise; },
    });
    await work;
    expect(fresh.openWindow).toHaveBeenCalledWith("/app");
  });
});
