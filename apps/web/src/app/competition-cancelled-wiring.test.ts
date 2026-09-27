import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const detail = readFileSync(
  join(process.cwd(), "apps", "mobile", "src", "app", "competition", "[id].tsx"),
  "utf8",
);

describe("cancelled competition screen wiring", () => {
  it("renders the cancellation explanation on the detail screen", () => {
    expect(detail).toContain("cancelledNotice(competition)");
  });

  it("gates record-winner on the shared open-state rule", () => {
    expect(detail).toContain("canRecordWinner={organising && competitionIsOpen(competition)}");
  });
});
