import { beforeEach, describe, expect, it, vi } from "vitest";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const COMPETITION_ID = "20000000-0000-4000-8000-000000000002";
const SQUAD_ID = "30000000-0000-4000-8000-000000000003";
const MATCH_ID = "40000000-0000-4000-8000-000000000004";
const DETAIL = {
  competition: {
    id: COMPETITION_ID,
    name: "Route League",
    format: "league" as const,
    status: "inviting" as const,
    entries: [],
  },
  fixtures: [],
  viewer: { isOrganizer: true },
  table: [],
};

const mocks = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  parseJson: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  respond: vi.fn(),
  schedule: vi.fn(),
  setTiebreak: vi.fn(),
}));

vi.mock("@campus-ball/db", () => ({ getDb: () => ({}) }));
vi.mock("@/server/http", () => ({
  apiResponse: async (work: () => Promise<unknown>) => Response.json(await work()),
  requireUserId: mocks.requireUserId,
  parseJson: mocks.parseJson,
  parseId: (value: string) => value,
}));
vi.mock("@/server/competition/service", () => ({
  createCompetitionService: () => ({
    list: mocks.list,
    get: mocks.get,
    create: mocks.create,
    respond: mocks.respond,
    schedule: mocks.schedule,
    setTiebreak: mocks.setTiebreak,
  }),
}));

import { GET as listCompetitions, POST as createCompetition } from "./route";
import { GET as getCompetition } from "./[id]/route";
import { POST as respondEntry } from "./[id]/entries/[squadId]/route";
import { POST as scheduleRound } from "./[id]/rounds/route";
import { POST as setTiebreak } from "../competition-fixtures/[id]/tiebreak/route";

describe("competition routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUserId.mockResolvedValue(USER_ID);
    mocks.list.mockResolvedValue([DETAIL.competition]);
    mocks.get.mockResolvedValue(DETAIL);
    mocks.create.mockResolvedValue(DETAIL);
    mocks.respond.mockResolvedValue(DETAIL);
    mocks.schedule.mockResolvedValue(DETAIL);
    mocks.setTiebreak.mockResolvedValue(DETAIL);
  });

  it("authenticates and wires list, detail, and create", async () => {
    const getRequest = new Request("https://ball.example/api/competitions");
    expect(await (await listCompetitions(getRequest)).json()).toEqual([DETAIL.competition]);
    expect(await (await getCompetition(getRequest,
      { params: Promise.resolve({ id: COMPETITION_ID }) })).json()).toEqual(DETAIL);
    const input = { name: "Route League", format: "league", squadIds: [] };
    mocks.parseJson.mockResolvedValueOnce(input);
    expect(await (await createCompetition(new Request("https://ball.example/api/competitions",
      { method: "POST" }))).json()).toEqual(DETAIL);
    expect(mocks.list).toHaveBeenCalledWith(USER_ID);
    expect(mocks.get).toHaveBeenCalledWith(COMPETITION_ID, USER_ID);
    expect(mocks.create).toHaveBeenCalledWith(input, USER_ID);
  });

  it("keeps entry, round, and tiebreak resource ids server-owned", async () => {
    const response = { accept: true };
    const schedule = { round: 1, fixtures: [] };
    const tiebreak = { winnerSquadId: SQUAD_ID };
    mocks.parseJson.mockResolvedValueOnce(response).mockResolvedValueOnce(schedule)
      .mockResolvedValueOnce(tiebreak);
    const request = new Request("https://ball.example/api/competitions", { method: "POST" });
    await respondEntry(request, { params: Promise.resolve({ id: COMPETITION_ID, squadId: SQUAD_ID }) });
    await scheduleRound(request, { params: Promise.resolve({ id: COMPETITION_ID }) });
    await setTiebreak(request, { params: Promise.resolve({ id: MATCH_ID }) });
    expect(mocks.respond).toHaveBeenCalledWith(COMPETITION_ID, SQUAD_ID, response, USER_ID);
    expect(mocks.schedule).toHaveBeenCalledWith(COMPETITION_ID, schedule, USER_ID);
    expect(mocks.setTiebreak).toHaveBeenCalledWith(MATCH_ID, tiebreak, USER_ID);
  });
});
