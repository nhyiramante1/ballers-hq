import { CREST_COLOUR_HEX } from "@campus-ball/shared";
import { SITE_URL } from "@campus-ball/shared/config";
import { initialsFor } from "@campus-ball/shared/avatar";
import { crestPlate } from "@campus-ball/shared/squad";
import type { PublicMatch, SquadCrestChoice } from "@campus-ball/shared/contract";

import { resultCardHeadline, type ResultCardData, type ResultCardSquad } from "@/server/match/result-card";

export type ResultPosterFormat = "feed" | "story";
export type ResultPosterTheme = "dark" | "light";

export type ResultPosterProps = {
  match: PublicMatch;
  card: ResultCardData;
  format: ResultPosterFormat;
  theme: ResultPosterTheme;
  dayLabel: string;
  kickoffTime: string;
};

export function resultPosterSize(format: ResultPosterFormat): { width: 1080; height: 1350 | 1920 } {
  return format === "story" ? { width: 1080, height: 1920 } : { width: 1080, height: 1350 };
}

function squadColour(crest: SquadCrestChoice | null, fallback: string): string {
  return crest ? CREST_COLOUR_HEX[crest.primary] : fallback;
}

function SquadMark({ squad, size = 150 }: { squad: ResultCardSquad; size?: number }) {
  const primary = squadColour(squad.crest, "#1d7635");
  const secondary = squad.crest ? CREST_COLOUR_HEX[squad.crest.secondary] : "#eef3f0";
  const plate = squad.crest ? crestPlate(squad.crest.primary) : "#eef3f0";
  return (
    <div style={{
      width: size,
      height: size,
      borderRadius: 999,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: plate,
      border: "5px solid rgba(255,255,255,.65)",
      color: primary,
      fontSize: Math.round(size * 0.3),
      fontWeight: 900,
      boxShadow: `inset 0 0 0 12px ${secondary}`,
    }}>
      {initialsFor(squad.name)}
    </div>
  );
}

export function ResultPoster({ match, card, format, theme, dayLabel, kickoffTime }: ResultPosterProps) {
  const story = format === "story";
  const dark = theme === "dark";
  const awayName = card.away?.name ?? card.opponentName;
  const away: ResultCardSquad | null = awayName
    ? card.away ?? { name: awayName, crest: null }
    : null;
  const scored = match.result?.homeScore !== null && match.result?.homeScore !== undefined &&
    match.result.awayScore !== null && match.result.awayScore !== undefined;
  const headline = resultCardHeadline({
    matchId: card.id,
    venueName: match.venueName,
    homeName: card.home.name,
    awayName,
    result: match.result ?? null,
    attendance: match.counts.checkedIn,
    mvp: card.mvp,
  });
  const background = dark ? "#0f1612" : "#eaf0ed";
  const foreground = dark ? "#eef3f0" : "#16221d";
  const muted = dark ? "#9ba8a1" : "#596760";
  const panel = dark ? "#242e29" : "#ffffff";
  const divider = dark ? "#404743" : "#a0a8a4";
  const primary = dark ? "#77d787" : "#1d7635";
  const homeColour = squadColour(card.home.crest, "#1d7635");
  const awayColour = away ? squadColour(away.crest, "#1a56db") : homeColour;

  return (
    <div style={{
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      backgroundColor: background,
      color: foreground,
      fontFamily: "sans-serif",
    }}>
      <div style={{
        height: story ? 790 : 585,
        display: "flex",
        position: "relative",
        overflow: "hidden",
        backgroundColor: homeColour,
      }}>
        <div style={{ width: away ? "52%" : "100%", height: "100%", display: "flex", backgroundColor: homeColour }} />
        {away ? <div style={{ width: "48%", height: "100%", display: "flex", backgroundColor: awayColour }} /> : null}
        <div style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "100%",
          height: "100%",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          padding: story ? "72px 70px 52px" : "54px 62px 40px",
          color: "#ffffff",
          background: "linear-gradient(180deg, rgba(0,0,0,.08), rgba(0,0,0,.34))",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: 26, fontWeight: 900, letterSpacing: 3 }}>BALLERS HQ</div>
            <div style={{ display: "flex", fontSize: 21, fontWeight: 800, letterSpacing: 2 }}>FINAL WHISTLE</div>
          </div>
          <div style={{ display: "flex", flexGrow: 1, alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ width: away ? "40%" : "100%", display: "flex", flexDirection: "column", alignItems: away ? "flex-start" : "center", gap: 18 }}>
              <SquadMark squad={card.home} size={story ? 170 : 142} />
              <div style={{ display: "flex", fontSize: story ? 45 : 38, fontWeight: 900, lineHeight: 1, textTransform: "uppercase" }}>{card.home.name}</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: 220 }}>
              {scored ? (
                <div style={{ display: "flex", fontSize: story ? 128 : 106, fontWeight: 900, letterSpacing: -7 }}>
                  {match.result!.homeScore}:{match.result!.awayScore}
                </div>
              ) : (
                <div style={{ display: "flex", fontSize: 34, fontWeight: 900, letterSpacing: 4 }}>FULL TIME</div>
              )}
            </div>
            {away ? (
              <div style={{ width: "40%", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 18, textAlign: "right" }}>
                <SquadMark squad={away} size={story ? 170 : 142} />
                <div style={{ display: "flex", fontSize: story ? 45 : 38, fontWeight: 900, lineHeight: 1, textTransform: "uppercase" }}>{away.name}</div>
              </div>
            ) : null}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 21, fontWeight: 800 }}>
            <div style={{ display: "flex" }}>{dayLabel.toUpperCase()} · {kickoffTime.toUpperCase()}</div>
            <div style={{ display: "flex" }}>{match.venueName.toUpperCase()}</div>
          </div>
        </div>
      </div>

      <div style={{
        display: "flex",
        flexDirection: "column",
        flexGrow: 1,
        padding: story ? "62px 72px 58px" : "42px 62px 38px",
      }}>
        <div style={{ display: "flex", color: primary, fontSize: 20, fontWeight: 900, letterSpacing: 4 }}>MATCH REPORT</div>
        <div style={{ display: "flex", fontSize: story ? 66 : 54, fontWeight: 900, lineHeight: 0.98, letterSpacing: -2, marginTop: 18, maxWidth: 900 }}>
          {headline}
        </div>
        <div style={{ display: "flex", gap: 18, marginTop: story ? 48 : 32 }}>
          <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, backgroundColor: panel, border: `2px solid ${divider}`, borderRadius: 18, padding: "24px 28px" }}>
            <div style={{ display: "flex", color: muted, fontSize: 17, fontWeight: 800, letterSpacing: 3 }}>PLAYED</div>
            <div style={{ display: "flex", fontSize: 36, fontWeight: 900, marginTop: 8 }}>
              {match.counts.checkedIn > 0 ? `${match.counts.checkedIn} players` : "Not recorded"}
            </div>
          </div>
          {card.mvp ? (
            <div style={{ display: "flex", flexDirection: "column", flexGrow: 1.5, backgroundColor: panel, border: `2px solid ${primary}`, borderRadius: 18, padding: "24px 28px" }}>
              <div style={{ display: "flex", color: primary, fontSize: 17, fontWeight: 900, letterSpacing: 3 }}>MATCH MVP</div>
              <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 8 }}>
                <div style={{ display: "flex", fontSize: 36, fontWeight: 900 }}>{card.mvp.name}</div>
                <div style={{ display: "flex", fontSize: 46, fontWeight: 900 }}>{card.mvp.score}</div>
              </div>
              <div style={{ display: "flex", color: muted, fontSize: 17, marginTop: 5 }}>Voted by {card.mvp.raterCount} players</div>
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", flexGrow: 1 }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderTop: `2px solid ${divider}`, paddingTop: 24 }}>
          <div style={{ display: "flex", color: muted, fontSize: 18 }}>Ratings appear only after reveal</div>
          <div style={{ display: "flex", fontSize: 22, fontWeight: 800 }}>{new URL(SITE_URL).host}</div>
        </div>
      </div>
    </div>
  );
}
