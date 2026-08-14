import { describe, expect, it, vi } from "vitest";
import { createMockApi } from "@campus-ball/shared/mock";
import { loadHomeMatches } from "./home-matches";

describe("loadHomeMatches", () => {
  it("uses the summary list once because viewer state is already present", async () => {
    const summaries = await createMockApi().listMatches();
    const list = vi.fn().mockResolvedValue(summaries);

    const result = await loadHomeMatches("viewer-id", { list });

    expect(list).toHaveBeenCalledOnce();
    expect(list).toHaveBeenCalledWith("viewer-id");
    expect(result).toEqual(summaries);
    expect(result.every((match) => "viewer" in match)).toBe(true);
  });
});
