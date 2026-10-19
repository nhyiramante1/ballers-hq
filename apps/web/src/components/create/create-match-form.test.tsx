import { readFileSync } from "node:fs";
import { join } from "node:path";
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
      "Players to lock",
      "Maximum (optional)",
      "Teams",
      "Someone has to bring",
      "Notes (optional)",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain('How long (minutes)');
    expect(html).toContain('Full time');
    expect(html).toContain('3 hours');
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

  it("asks which squad, and states its loading case too", () => {
    const html = renderToStaticMarkup(<CreateMatchForm />);

    expect(html).toContain("Which squad");
    expect(html).toContain("Loading your squads…");
  });
});

/**
 * **The wiring, which the renderer above cannot reach — CV-99.**
 *
 * Effects do not run under `renderToStaticMarkup`, so the squad list never resolves here and no
 * assertion above can observe what `submit` sends or which zone the kickoff is converted through.
 * **Those two are the entire defect**: the form sent no `squadId`, and converted a typed wall
 * clock through a hardcoded zone, storing an Accra squad's 4:00 PM as 20:00Z.
 *
 * So this reads the source, for the same reason CV-93's and CN-A1's guards do. It is crude, and
 * the alternative is a fix whose load-bearing half nothing checks — which is the shape this board
 * has caught four times today.
 *
 * **It asserts the answer is USED, not merely computed.** A `zone` that is derived and then not
 * passed to `kickoffIso` is the same defect wearing a different hat, and a guard that only proved
 * the derivation exists would pass straight through it.
 */
describe("the create form sends the squad and converts in its zone", () => {
  const source = readFileSync(join(process.cwd(), "apps", "web", "src", "components", "create", "create-match-form.tsx"), "utf8");

  it("submits a squadId rather than letting the server resolve one", () => {
    // The server refuses a multi-squad host outright, so a form that sends nothing is a dead
    // end rather than a convenience — 97587e9.
    expect(source).toMatch(/safeParse\(\{\s*squadId,/);
  });

  it("converts the kickoff through the selected squad's zone, not a constant", () => {
    expect(source).toContain("selectedSquad?.timezone");
    // Used, not merely derived.
    expect(source).toContain("kickoffIso(kickoffDate, kickoffTime, zone)");
    // The constant survives only as the pre-load fallback, never as the conversion argument.
    expect(source).not.toContain("kickoffIso(kickoffDate, kickoffTime, TIMEZONE)");
  });
});
