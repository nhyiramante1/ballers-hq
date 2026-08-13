import { getDb } from "@campus-ball/db";
import { guestTapInInput, publicMatchSchema } from "@campus-ball/shared";
import { apiResponse, parseJson } from "@/server/http";
import { tapInAsGuest } from "@/server/match/guest";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  return apiResponse(async () => {
    const input = await parseJson(request, guestTapInInput);
    const { slug } = await params;
    return publicMatchSchema.parse(await tapInAsGuest(getDb(), slug, input));
  });
}
