import { publicMatchSchema } from "@campus-ball/shared";
import { getDb } from "@campus-ball/db";
import { apiResponse, optionalUserId } from "@/server/http";
import { getPublicMatch } from "@/server/match/guest";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return apiResponse(async () => {
    const { slug } = await params;
    return publicMatchSchema.parse(await getPublicMatch(getDb(), slug, await optionalUserId(request)));
  });
}
