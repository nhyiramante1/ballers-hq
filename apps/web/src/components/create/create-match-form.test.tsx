import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CreateMatchForm } from "./create-match-form";

/**
 * `useRouter` needs app-router context this renderer has not got — the same wall
 * `SessionNavView` and the home cards hit. Stubbed rather than routed through props: the
 * router is not what any of these assertions are about.
 */
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

/**
 * **What this file can and cannot prove.** Effects do not run under
 * `renderToStaticMarkup`, so the venue list is always in its loading state here and the
 * submit path is never exercised. It covers the field set, the defaults and the copy.
 *
 * It does **not** cover layout, overflow or touch targets, and CV-12's brief says plainly
 * that a screen with a date field, a venue picker and role toggles is exactly the kind of
 * thing that looks right in markup and wrong on screen. That pass needs a signed-in
 * browser session, which this environment does not have.
 */
describe("CreateMatchForm", () => {
  it("offers the same field set the mobile screen settled on", () => {
    const html = renderToStaticMarkup(<CreateMatchForm />);

    for (const label of [
      "Where",
      "Date",
      "Kickoff",
      "How long (minutes)",
      "Players to lock",
      "Maximum (optional)",
      "Teams",
      "Someone has to bring",
      "Notes (optional)",
    ]) {
      expect(html).toContain(label);
    }
  });

  it("uses native date and time inputs rather than parsed free text", () => {
    const html = renderToStaticMarkup(<CreateMatchForm />);

    // The mobile screen takes "YYYY-MM-DD" and "4:00 PM" as text because it has to. Here
    // the platform supplies pickers, so there is no format to mistype.
    expect(html).toContain('type="date"');
    expect(html).toContain('type="time"');
  });

  it("starts a week out at the squad's usual hour", () => {
    const html = renderToStaticMarkup(<CreateMatchForm />);

    expect(html).toContain('value="16:00"');
    // The date is computed rather than a literal, so assert the shape and that it is in
    // the future rather than a fixed string — a hard-coded default is the thing this
    // replaced, and pinning one here would reintroduce it in the test.
    const date = /value="(\d{4}-\d{2}-\d{2})"/.exec(html)?.[1];
    expect(date).toBeDefined();
    expect(new Date(`${date}T00:00:00.000Z`).getTime()).toBeGreaterThan(Date.now());
  });

  it("says what the required roles actually do", () => {
    const html = renderToStaticMarkup(<CreateMatchForm />);

    // "Someone has to bring" plus the consequence, rather than the bare word "roles":
    // the rule that a match cannot lock without a ball is the product's whole premise and
    // is invisible if the field is only labelled.
    expect(html).toContain("cannot lock until every one of these is claimed");
  });

  /**
   * CV-48. The owner saw the kickoff error twice on a real build because it *was* twice:
   * one validation key, `issues.kickoffAt`, passed to both the date `Field` and the time
   * `Field`.
   *
   * This asserts the slot count rather than the message, and that is deliberate. Effects
   * do not run under `renderToStaticMarkup`, so no submit happens and `issues` is empty
   * here — a test looking for the sentence would pass for the wrong reason, on a form that
   * never rendered an error at all. The live region is unconditional precisely so it is
   * countable in exactly this harness, and so the count is a property of the wiring rather
   * than of the state.
   *
   * Mutation-checked: restoring `error={issues.kickoffAt}` on either `Field` and re-adding
   * a second region fails this on `2`.
   */
  it("gives the kickoff error exactly one home, described by both inputs", () => {
    const html = renderToStaticMarkup(<CreateMatchForm />);

    expect(html.match(/id="kickoff-error"/g)).toHaveLength(1);
    // Both halves of the pair point at that one region: the date and the time compose a
    // single instant, so an error about it belongs to neither field alone.
    expect(html.match(/aria-describedby="kickoff-error"/g)).toHaveLength(2);
  });

  it("keeps the venue list in a stated loading state rather than an empty one", () => {
    const html = renderToStaticMarkup(<CreateMatchForm />);

    // An empty radiogroup reads as "no pitches exist"; this is the case where the fetch
    // has not resolved, and the two must not look the same.
    expect(html).toContain("Loading pitches…");
  });
});
