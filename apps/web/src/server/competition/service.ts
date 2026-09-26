import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import {
  competitionEntries,
  competitions,
  squadMembers,
  squads,
  type Db,
} from "@campus-ball/db";

import { ApiError } from "../errors";
import { acceptableName } from "../moderation/name-filter";
import { loadOrganizerFixtureSquads } from "../match/organizer-fixture";
import type { DbLike } from "../match/repository";

export type CreateCompetitionCommand = {
  name: string;
  format: "league" | "knockout";
  squadIds: string[];
};

export type CompetitionEntryResponseCommand = {
  response: "accepted" | "declined";
};

function assertSquadCount(format: CreateCompetitionCommand["format"], count: number): void {
  const valid = format === "league" ? count >= 3 && count <= 12 : count >= 4 && count <= 16;
  if (!valid) {
    throw new ApiError("validation_failed", format === "league"
      ? "A league needs 3 to 12 squads"
      : "A knockout competition needs 4 to 16 squads");
  }
}

async function requireSquadController(
  tx: DbLike,
  squadId: string,
  userId: string,
): Promise<void> {
  const [membership] = await tx.select({ role: squadMembers.role })
    .from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(and(
      eq(squadMembers.squadId, squadId),
      eq(squadMembers.userId, userId),
      inArray(squadMembers.role, ["owner", "manager"]),
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
    ));
  if (!membership) throw new ApiError("forbidden", "A squad owner or manager must do that");
}

export function createCompetitionService(db: Db) {
  async function get(id: string) {
    const [competition] = await db.select().from(competitions).where(eq(competitions.id, id));
    if (!competition) throw new ApiError("not_found", "Competition not found");
    const entries = await db.select().from(competitionEntries)
      .where(eq(competitionEntries.competitionId, id))
      .orderBy(asc(competitionEntries.seed));
    return { ...competition, entries };
  }

  return {
    async create(input: CreateCompetitionCommand, organizerUserId: string) {
      const name = acceptableName(input.name, "Competition name");
      if (name.length < 2 || name.length > 60) {
        throw new ApiError("validation_failed", "Competition name must be 2 to 60 characters");
      }
      assertSquadCount(input.format, input.squadIds.length);
      const id = crypto.randomUUID();
      await db.transaction(async (tx) => {
        await loadOrganizerFixtureSquads(tx, input.squadIds, organizerUserId);
        await tx.insert(competitions).values({
          id,
          organizerUserId,
          name,
          format: input.format,
        });
        await tx.insert(competitionEntries).values(input.squadIds.map((squadId, index) => ({
          competitionId: id,
          squadId,
          seed: index + 1,
        })));
      });
      return get(id);
    },

    async respond(
      competitionId: string,
      squadId: string,
      input: CompetitionEntryResponseCommand,
      actorId: string,
      now = new Date(),
    ) {
      await db.transaction(async (tx) => {
        const [competition] = await tx.select().from(competitions)
          .where(eq(competitions.id, competitionId)).for("update");
        if (!competition) throw new ApiError("not_found", "Competition not found");
        if (competition.status !== "inviting") {
          throw new ApiError("validation_failed", "Competition invitations are closed");
        }
        const [entry] = await tx.select().from(competitionEntries).where(and(
          eq(competitionEntries.competitionId, competitionId),
          eq(competitionEntries.squadId, squadId),
        )).for("update");
        if (!entry) throw new ApiError("not_found", "Competition invitation not found");
        if (entry.acceptedAt !== null || entry.declinedAt !== null) {
          throw new ApiError("validation_failed", "This invitation already has a response");
        }
        await requireSquadController(tx, squadId, actorId);
        await tx.update(competitionEntries).set(input.response === "accepted" ? {
          acceptedAt: now, declinedAt: null, respondedBy: actorId,
        } : {
          acceptedAt: null, declinedAt: now, respondedBy: actorId,
        }).where(eq(competitionEntries.id, entry.id));

        const pending = await tx.select({ id: competitionEntries.id }).from(competitionEntries)
          .where(and(
            eq(competitionEntries.competitionId, competitionId),
            isNull(competitionEntries.acceptedAt),
            isNull(competitionEntries.declinedAt),
          )).limit(1);
        if (pending.length === 0) {
          await tx.update(competitions).set({ status: "active" })
            .where(eq(competitions.id, competitionId));
        }
      });
      return get(competitionId);
    },
    get,
  };
}
