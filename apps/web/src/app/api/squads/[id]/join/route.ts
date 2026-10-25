import { getDb } from "@campus-ball/db";
import { squadSchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { notifySquadMemberJoined } from "@/server/push/squad-events";
import { bestEffortApnsSender } from "@/server/push/runtime";
import { joinSquadWithNotice } from "@/server/squad/membership";
import { notifyRecruitQualified } from '@/server/push/recruiting-events';

/**
 * `POST /api/squads/[id]/join` — immediate for public squads and refused for private ones.
 * Invitation acceptance has its own route and admission flag. No body: the squad comes from
 * the path and the person from the session.
 *
 * A new membership tells the rest of the squad (owner, 2026-10-01), best-effort after commit.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id } = await params;
    const squadId = parseId(id);
    const db = getDb();
    const { squad, notification } = await joinSquadWithNotice(db, { squadId, userId });
    if (notification) await notifySquadMemberJoined(db, bestEffortApnsSender(), notification);
    await notifyRecruitQualified(db, bestEffortApnsSender(), userId);
    return squadSchema.parse(squad);
  });
}
