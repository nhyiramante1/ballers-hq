import type { Metadata } from "next";
import type { SquadSearchResult } from "@campus-ball/shared/contract";

export function squadLinkMetadata(squad: SquadSearchResult | null): Metadata {
  if (squad === null) {
    return {
      title: "This squad link isn't open",
      description: "Open Calvin Ballers to find a squad.",
      robots: { index: false, follow: false },
    };
  }

  const title = `Join ${squad.name} on Calvin Ballers`;
  const description = `${squad.memberCount} ${squad.memberCount === 1 ? "member" : "members"} · Join ${squad.name}.`;
  return { title, description, openGraph: { title, description } };
}
