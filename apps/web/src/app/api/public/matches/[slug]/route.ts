import { publicMatchSchema } from "@campus-ball/shared";
import { getDb } from "@campus-ball/db";
import { apiResponse } from "@/server/http";
import { getPublicMatch } from "@/server/match/guest";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return apiResponse(async () => {
    const { slug } = await params;
    return publicMatchSchema.parse(await getPublicMatch(getDb(), slug));
  });
}
