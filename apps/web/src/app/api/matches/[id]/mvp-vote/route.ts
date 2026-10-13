import { getDb } from "@campus-ball/db";
import {
  mvpVoteClearSchema,
  mvpVoteInputSchema,
  mvpVoteSubmissionSchema,
} from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { clearMvpVote, submitMvpVote } from "@/server/mvp/service";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const voterId = await requireUserId(request);
    const matchId = parseId((await params).id);
    const input = await parseJson(request, mvpVoteInputSchema);
    return mvpVoteSubmissionSchema.parse(await submitMvpVote(getDb(), {
      matchId,
      voterId,
      candidatePlayerId: input.candidatePlayerId,
    }));
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const voterId = await requireUserId(request);
    const matchId = parseId((await params).id);
    return mvpVoteClearSchema.parse(await clearMvpVote(getDb(), { matchId, voterId }));
  });
}
