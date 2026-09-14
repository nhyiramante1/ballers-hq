import { describe, expect, it, vi } from "vitest";

import {
  createConcurrentTestDatabase,
  type ConcurrentTestDependencies,
} from "./concurrency-testing";

type SqlClient = ReturnType<ConcurrentTestDependencies["connect"]>;

function fakeSql(end = vi.fn().mockResolvedValue(undefined)): SqlClient {
  return Object.assign(vi.fn(), { end }) as unknown as SqlClient;
}

function successfulDependencies(overrides: Partial<ConcurrentTestDependencies> = {}) {
  const server = {
    initialise: vi.fn().mockResolvedValue(undefined),
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
  };
  const removeTempDirectory = vi.fn().mockResolvedValue(undefined);
  const connect = vi.fn(() => fakeSql());
  const dependencies: ConcurrentTestDependencies = {
    createTempDirectory: vi.fn().mockResolvedValue("C:/owned/concurrency-database"),
    allocatePort: vi.fn().mockResolvedValue(54329),
    createServer: vi.fn(() => server),
    connect,
    applyMigrations: vi.fn().mockResolvedValue(undefined),
    removeTempDirectory,
    ...overrides,
  };
  return { dependencies, server, connect, removeTempDirectory };
}

describe("concurrent test database lifecycle", () => {
  it("removes only its owned directory when setup fails before server construction", async () => {
    const primary = new Error("port allocation failed");
    const { dependencies, removeTempDirectory } = successfulDependencies({
      allocatePort: vi.fn().mockRejectedValue(primary),
    });

    await expect(createConcurrentTestDatabase(dependencies)).rejects.toBe(primary);
    expect(dependencies.createServer).not.toHaveBeenCalled();
    expect(removeTempDirectory).toHaveBeenCalledExactlyOnceWith("C:/owned/concurrency-database");
  });

  it("attempts server shutdown after a partial start failure, then removes its directory", async () => {
    const primary = new Error("partial start failed");
    const setup = successfulDependencies();
    setup.server.start.mockRejectedValue(primary);

    await expect(createConcurrentTestDatabase(setup.dependencies)).rejects.toBe(primary);
    expect(setup.server.stop).toHaveBeenCalledOnce();
    expect(setup.removeTempDirectory)
      .toHaveBeenCalledExactlyOnceWith("C:/owned/concurrency-database");
  });

  it("retains the setup error together with server and directory cleanup failures", async () => {
    const primary = new Error("start failed");
    const stopError = new Error("stop failed");
    const removeError = new Error("remove failed");
    const setup = successfulDependencies();
    setup.server.start.mockRejectedValue(primary);
    setup.server.stop.mockRejectedValue(stopError);
    setup.removeTempDirectory.mockRejectedValue(removeError);

    const failure = await createConcurrentTestDatabase(setup.dependencies).catch((error) => error);
    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).errors).toEqual([primary, stopError, removeError]);
    expect((failure as Error).cause).toBe(primary);
  });

  it("refuses reset after close without opening another connection", async () => {
    const setup = successfulDependencies();
    const harness = await createConcurrentTestDatabase(setup.dependencies);
    expect(setup.connect).toHaveBeenCalledOnce();

    await harness.close();

    await expect(harness.reset()).rejects.toThrow("Concurrent test database is closed");
    expect(setup.connect).toHaveBeenCalledOnce();
    expect(setup.server.stop).toHaveBeenCalledOnce();
    expect(setup.removeTempDirectory)
      .toHaveBeenCalledExactlyOnceWith("C:/owned/concurrency-database");
  });
});
