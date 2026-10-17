import { createMockApi, createReviewFixtureState } from "@campus-ball/shared/mock";
import type { PublicMatch } from "@campus-ball/shared/contract";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GuestTapInForm } from "./guest-tap-in-form";

const hooks = vi.hoisted(() => ({ active: false, cursor: 0, values: [] as unknown[] }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (initial: unknown) => {
      if (!hooks.active) return actual.useState(initial);
      const index = hooks.cursor++;
      if (!(index in hooks.values)) hooks.values[index] = initial;
      return [hooks.values[index], (value: unknown) => { hooks.values[index] = value; }];
    },
    useRef: (initial: unknown) => {
      if (!hooks.active) return actual.useRef(initial);
      const index = hooks.cursor++;
      if (!(index in hooks.values)) hooks.values[index] = { current: initial };
      return hooks.values[index];
    },
  };
});

afterEach(() => {
  hooks.active = false;
  hooks.cursor = 0;
  hooks.values = [];
});

type FormNodeProps = {
  children?: ReactNode;
  onChange: (event: { target: { value: string } }) => void;
  onSubmit: (event: { preventDefault: () => void }) => Promise<void>;
  value?: string;
  required?: boolean;
  "aria-invalid"?: boolean;
};

function descendants(node: ReactNode): ReactElement<FormNodeProps>[] {
  if (Array.isArray(node)) return node.flatMap(descendants);
  if (!isValidElement<FormNodeProps>(node)) return [];
  return [node, ...descendants(node.props.children)];
}

async function acceptedFixture() {
  const state = createReviewFixtureState(new Date("2026-09-11T12:00:00.000Z"));
  const detail = state.matches[0]!;
  const away = state.squads[1]!;
  detail.awaySquad = { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest };
  detail.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
  detail.players = detail.players.map((player) => ({ ...player, squadId: detail.squad.id }));
  const api = createMockApi(state);
  return { api, match: await api.getPublicMatch(detail.slug) };
}

function interactiveForm(match: PublicMatch, submit = vi.fn()) {
  hooks.active = true;
  const render = () => {
    hooks.cursor = 0;
    return descendants(GuestTapInForm({ match, submit }));
  };
  return { render, submit };
}

describe("GuestTapInForm", () => {
  it("renders honest pending-approval copy and both required fields", async () => {
    const match = await createMockApi().getPublicMatch("friday-fill");
    const html = renderToStaticMarkup(<GuestTapInForm match={match} />);
    expect(html).toContain("Tap in as a guest");
    expect(html).toContain("host must approve");
    expect(html).toContain("Name");
    expect(html).toContain("Snap handle");
    expect(html).not.toContain("guaranteed");
  });

  it("reproduces the accepted match refusal when a guest sends no squad", async () => {
    const { api, match } = await acceptedFixture();
    expect(match.guestSquadChoices).toHaveLength(2);
    await expect(api.tapInAsGuest(match.slug, { name: "Guest Player" }))
      .rejects.toMatchObject({ code: "validation_failed" });
  });

  it("offers both named squads with no default and blocks submission until selected", async () => {
    const { match } = await acceptedFixture();
    const form = interactiveForm(match);
    form.render().find((node) => node.type === "input")!.props.onChange({ target: { value: "Guest Player" } });
    const picker = form.render().find((node) => node.type === "select" && node.props.required);
    expect(picker).toBeDefined();
    expect(picker!.props.value).toBe("");
    expect(descendants(picker!.props.children).filter((node) => node.type === "option").map((node) => node.props.children))
      .toEqual(["Choose your squad", ...match.guestSquadChoices!.map((squad) => squad.name)]);
    await form.render().find((node) => node.type === "form")!.props.onSubmit({ preventDefault() {} });
    expect(form.submit).not.toHaveBeenCalled();
    expect(form.render().find((node) => node.type === "select" && node.props.required)!.props["aria-invalid"]).toBe(true);
  });

  it.each([0, 1])("submits the selected squad %i and reaches pending approval", async (sideIndex) => {
    const { api, match } = await acceptedFixture();
    const submit = vi.fn(async (_url: string, init: RequestInit) => Response.json(
      await api.tapInAsGuest(match.slug, JSON.parse(init.body as string)),
    ));
    const form = interactiveForm(match, submit);
    form.render().find((node) => node.type === "input")!.props.onChange({ target: { value: "Guest Player" } });
    const squadId = match.guestSquadChoices![sideIndex]!.id;
    form.render().find((node) => node.type === "select" && node.props.required)!.props.onChange({ target: { value: squadId } });
    await form.render().find((node) => node.type === "form")!.props.onSubmit({ preventDefault() {} });
    expect(JSON.parse(submit.mock.calls[0]![1].body as string)).toMatchObject({ name: "Guest Player", squadId });
    expect(form.render().find((node) => node.type === "h2")!.props.children).toBe("Tap-in sent");
  });

  it.each([0, 1])("does not show a picker with %i available squad choices", async (count) => {
    const { match } = await acceptedFixture();
    match.guestSquadChoices = match.guestSquadChoices!.slice(0, count);
    const html = renderToStaticMarkup(<GuestTapInForm match={match} />);
    expect(html).not.toContain("Choose your squad");
    expect(html).toContain("Only your name is required");
  });

  it.each([0, 1])("preserves ordinary tap-in with %i available choices", async (count) => {
    const { match } = await acceptedFixture();
    match.guestSquadChoices = match.guestSquadChoices!.slice(0, count);
    const submit = vi.fn(async () => Response.json(match));
    const form = interactiveForm(match, submit);
    form.render().find((node) => node.type === "input")!.props.onChange({ target: { value: "Guest Player" } });
    await form.render().find((node) => node.type === "form")!.props.onSubmit({ preventDefault() {} });
    const input = JSON.parse(form.submit.mock.calls[0]![1].body as string);
    expect(input).toEqual(count === 1
      ? { name: "Guest Player", squadId: match.guestSquadChoices![0]!.id }
      : { name: "Guest Player" });
    expect(form.render().find((node) => node.type === "h2")!.props.children).toBe("Tap-in sent");
  });

  it("rejects a squad not offered by the public projection", async () => {
    const { match } = await acceptedFixture();
    const form = interactiveForm(match);
    form.render().find((node) => node.type === "input")!.props.onChange({ target: { value: "Guest Player" } });
    form.render().find((node) => node.type === "select" && node.props.required)!.props.onChange({ target: { value: "another-squad" } });
    await form.render().find((node) => node.type === "form")!.props.onSubmit({ preventDefault() {} });
    expect(form.submit).not.toHaveBeenCalled();
  });
});
