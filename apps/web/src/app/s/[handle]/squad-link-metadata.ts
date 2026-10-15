import type { Metadata } from "next";
import { APP_NAME } from "@campus-ball/shared/config";
import type { SquadSearchResult } from "@campus-ball/shared/contract";

/** `APP_NAME`, not the literal: the owner is weighing a rename, and a preview is where a stale name shows. */

export function squadLinkMetadata(squad: SquadSearchResult | null): Metadata {
  if (squad === null) {
    return {
      title: "This squad link isn't open",
      description: `Open ${APP_NAME} to find a squad.`,
      robots: { index: false, follow: false },
    };
  }

  const title = `Join ${squad.name} on ${APP_NAME}`;
  const description = `${squad.memberCount} ${squad.memberCount === 1 ? "member" : "members"} · Join ${squad.name}.`;
  return { title, description, openGraph: { title, description } };
}
