import { describe, expect, it } from "vitest";

import { APP_NAME, APP_SCHEME, APP_SHORT_NAME, BUNDLE_ID } from "./config";
import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME } from "./squad";

describe("Build 20 product identity", () => {
  it("uses Ballers HQ for the mutable display identity", () => {
    expect(APP_NAME).toBe("Ballers HQ");
    expect(APP_SHORT_NAME).toBe("Ballers HQ");
  });

  it("does not rename installed-app or legacy-data identifiers", () => {
    expect(BUNDLE_ID).toBe("com.nhyiramante.realballers");
    expect(APP_SCHEME).toBe("realballers");
    expect(LEGACY_SQUAD_NAME).toBe("Calvin Ballers");
    expect(LEGACY_SQUAD_HANDLE).toBe("calvin-ballers");
  });
});
