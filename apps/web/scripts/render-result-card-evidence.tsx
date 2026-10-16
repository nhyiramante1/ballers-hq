import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { ImageResponse } from "next/og";
import type { PublicMatch } from "@campus-ball/shared/contract";

import { ResultPoster, resultPosterSize, type ResultPosterFormat, type ResultPosterTheme } from "../src/og/ResultPoster";
import {
  loadResultPosterCrestSources,
  resultPosterAppIcon,
  resultPosterBoldFont,
} from "../src/og/result-poster-assets.server";
import type { ResultCardData } from "../src/server/match/result-card";

const output = resolve(process.cwd(), "../../docs/product/result-card-evidence");

// A local, non-production copy of the owner-named 13 October match's public shape.
// Names, result, attendance and rating values are illustrative evidence only.
const match: PublicMatch = {
  result: { status: "final", outcome: "home_win", forfeitedSide: null, homeScore: 3, awayScore: 2 },
  slug: "today-local-shape",
  status: "settled",
  venueName: "Huizenga Tennis & Track",
  venueArea: "Allendale",
  kickoffAt: "2026-10-13T23:00:00.000Z",
  timezone: "America/Detroit",
  minPlayers: 10,
  counts: { confirmed: 18, guestsPending: 0, expectedTurnout: 17, checkedIn: 18 },
  guestSquadChoices: [],
  players: [],
  roles: [],
};

const card: ResultCardData = {
  id: "f35572a8-local-shape",
  status: "settled",
  home: { name: "Riverside FC", crest: { id: "lion", primary: "crimson", secondary: "gold" } },
  away: { name: "Eastside United", crest: { id: "eagle", primary: "royal", secondary: "white" } },
  opponentName: null,
  result: match.result ?? null,
  // Today's real shape: a reported 5-1 still inside its dispute window, seven who took part.
  score: { home: 5, away: 1, pending: true },
  playedCount: 7,
  ratingsRevealed: true,
  mvp: { name: "Maya Brooks", score: 86, dayRating: 8.6, raterCount: 4, voted: false },
};

async function main() {
  await mkdir(output, { recursive: true });
  const [crestSources, appIconSrc, boldFont] = await Promise.all([
    loadResultPosterCrestSources([card.home.crest, card.away?.crest]),
    resultPosterAppIcon,
    resultPosterBoldFont,
  ]);
  for (const format of ["feed", "story"] as const satisfies readonly ResultPosterFormat[]) {
    for (const theme of ["dark", "light"] as const satisfies readonly ResultPosterTheme[]) {
      const response = new ImageResponse(
        <ResultPoster
          match={match}
          card={card}
          format={format}
          theme={theme}
          crestSources={crestSources}
          appIconSrc={appIconSrc}
          dayLabel="Tue, Oct 13"
          kickoffTime="7:00 PM"
        />,
        {
          ...resultPosterSize(format),
          fonts: [{ name: "Inter", data: boldFont, weight: 700, style: "normal" }],
        },
      );
      await writeFile(resolve(output, `poster-${theme}-${format}.png`), Buffer.from(await response.arrayBuffer()));
    }
  }
}

void main();
