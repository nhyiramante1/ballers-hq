import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFixtureState } from "@campus-ball/shared/mock";
import { matchDetailSchema, myProfileSchema } from "@campus-ball/shared";
const spies = vi.hoisted(() => ({ auth: vi.fn(), save: vi.fn(), generate: vi.fn(), sharing: vi.fn(),
  preference: vi.fn(), account: vi.fn(), get: vi.fn(), getMine: vi.fn(), sequence: [] as string[] }));
vi.mock("@campus-ball/db", () => ({ getDb: () => ({ disposable: true }) }));
vi.mock("@/server/http", async original => ({ ...await original<typeof import("@/server/http")>(), requireUserId: spies.auth }));
vi.mock("@/server/lineup/service", () => ({ saveSideLineup: spies.save, generateSideLineup: spies.generate, updateSideSharing: spies.sharing }));
vi.mock("@/server/lineup/preferences", () => ({ updateMatchLineupView: spies.preference, updateAccountLineupView: spies.account }));
vi.mock("@/server/match/service", () => ({ createMatchService: () => ({ get: spies.get }) }));
vi.mock("@/server/player/service", () => ({ createPlayerService: () => ({ getMine: spies.getMine }) }));
import { PUT as save } from "../../app/api/matches/[id]/lineup/side/route";
import { POST as generate } from "../../app/api/matches/[id]/lineup/side/generate/route";
import { PUT as sharing } from "../../app/api/matches/[id]/lineup/sharing/route";
import { PUT as preference } from "../../app/api/matches/[id]/lineup/view/route";
import { PUT as account } from "../../app/api/me/lineup-view/route";
const actorId = "10000000-0000-4000-8000-000000000001";
const matchId = "20000000-0000-4000-8000-000000000001";
const sideSquadId = "30000000-0000-4000-8000-000000000001";
const detail = createFixtureState().matches[0]!;
const rows = [
  { name: "save", handler: save, spy: spies.save, method: "PUT", input: { sideSquadId, expectedRevision: 1, expectedSettingsRevision: 2, assignments: [] } },
  { name: "generate", handler: generate, spy: spies.generate, method: "POST", input: { sideSquadId, expectedRevision: 1, expectedSettingsRevision: 2 } },
  { name: "sharing", handler: sharing, spy: spies.sharing, method: "PUT", input: { sideSquadId, expectedSettingsRevision: 2, shareLineupWithOpponent: false } },
  { name: "preference", handler: preference, spy: spies.preference, method: "PUT", input: { sideSquadId, expectedPreferenceRevision: 3, mode: null } },
];
describe("dedicated item-10 route composition", () => {
  beforeEach(() => {
    vi.clearAllMocks(); spies.sequence.length = 0;
    spies.auth.mockResolvedValue(actorId);
    for (const row of rows) row.spy.mockImplementation(async () => {
      spies.sequence.push("write:start"); await Promise.resolve(); spies.sequence.push("write:settled");
    });
    spies.get.mockImplementation(async () => { spies.sequence.push("read"); return { ...detail, internalOnly: "strip" }; });
  });
  it.each(rows)("$name authenticates, parses, awaits and reloads only the selected projection", async row => {
    const req = new Request(`https://local.test/api/matches/${matchId}/lineup`, { method: row.method, body: JSON.stringify(row.input) });
    const response = await row.handler(req, { params: Promise.resolve({ id: matchId }) });
    expect(response.status).toBe(200);
    if (row.name === "preference") expect(row.spy).toHaveBeenCalledWith({ disposable: true }, actorId, matchId, row.input);
    else expect(row.spy).toHaveBeenCalledWith({ disposable: true }, { actorId, matchId, input: row.input });
    expect(spies.get).toHaveBeenCalledWith(matchId, actorId, sideSquadId);
    expect(spies.sequence).toEqual(["write:start", "write:settled", "read"]);
    expect(await response.json()).toEqual(matchDetailSchema.parse(detail));
  });
  it.each(rows)("$name refuses malformed side/revision before a write or read", async row => {
    const response = await row.handler(new Request("https://local.test/", { method: row.method,
      body: JSON.stringify({ ...row.input, sideSquadId: "wrong", expectedSettingsRevision: -1, expectedPreferenceRevision: -1 }) }),
    { params: Promise.resolve({ id: matchId }) });
    expect(response.status).toBe(422);
    expect(row.spy).not.toHaveBeenCalled(); expect(spies.get).not.toHaveBeenCalled();
  });
  it("account preference is user-scoped and reloads the private profile", async () => {
    const profile = { ...createFixtureState().players[0]!, supportsSquadMatchSettings: true, lineupViewMode: "ours", lineupViewRevision: 1 };
    spies.getMine.mockResolvedValue(profile);
    const input = { mode: "ours", expectedPreferenceRevision: 0 };
    const response = await account(new Request("https://local.test/api/me/lineup-view", { method: "PUT", body: JSON.stringify(input) }));
    expect(spies.account).toHaveBeenCalledWith({ disposable: true }, actorId, input);
    expect(spies.getMine).toHaveBeenCalledWith(actorId);
    expect(await response.json()).toEqual(myProfileSchema.parse(profile));
  });
});
