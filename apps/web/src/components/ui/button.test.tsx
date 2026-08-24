import type { ReactElement } from "react";
import type { ButtonHTMLAttributes } from "react";
import { describe, expect, it } from "vitest";

import { Button } from "./button";

describe("Button touch targets", () => {
  it("keeps the small variant at the 44px minimum", () => {
    const output = Button({ children: "Review", size: "sm" }) as ReactElement<
      ButtonHTMLAttributes<HTMLButtonElement>
    >;

    expect(output.props.className?.split(" ")).toContain("h-11");
    expect(output.props.className?.split(" ")).not.toContain("h-9");
  });
});
