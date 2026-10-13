import { CREST_COLOUR_HEX } from "@campus-ball/shared";
import { SITE_URL } from "@campus-ball/shared/config";
import { initialsFor } from "@campus-ball/shared/avatar";
import { crestPlate } from "@campus-ball/shared/squad";
import type { PublicMatch, SquadCrestChoice } from "@campus-ball/shared/contract";

import { resultCardHeadline, type ResultCardData, type ResultCardSquad } from "@/server/match/result-card";

export type ResultPosterFormat = "feed" | "story";
export type ResultPosterTheme = "dark" | "light";
export type ResultPosterCrestSources = Record<string, { primary: string; secondary: string }>;

export function resultPosterCrestKey(crest: SquadCrestChoice): string {
  return `${crest.id}:${crest.primary}:${crest.secondary}`;
}

export type ResultPosterProps = {
  match: PublicMatch;
  card: ResultCardData;
  format: ResultPosterFormat;
  theme: ResultPosterTheme;
  dayLabel: string;
  kickoffTime: string;
  crestSources?: ResultPosterCrestSources;
  appIconSrc?: string;
};

export function resultPosterSize(format: ResultPosterFormat): { width: 1080; height: 1350 | 1920 } {
  return format === "story" ? { width: 1080, height: 1920 } : { width: 1080, height: 1350 };
}

function squadColour(crest: SquadCrestChoice | null, fallback: string): string {
  return crest ? CREST_COLOUR_HEX[crest.primary] : fallback;
}

function CrestArt({ crest, sources, size }: {
  crest: SquadCrestChoice;
  sources: ResultPosterCrestSources;
  size: number;
}) {
  const art = sources[resultPosterCrestKey(crest)];
  if (!art) return null;
  return (
    <div style={{ width: size, height: size, display: "flex", position: "relative" }}>
      <img src={art.secondary} width={size} height={size} style={{ position: "absolute", left: 0, top: 0, objectFit: "contain" }} alt="" />
      <img src={art.primary} width={size} height={size} style={{ position: "absolute", left: 0, top: 0, objectFit: "contain" }} alt="" />
    </div>
  );
}

function SquadMark({ squad, sources, size = 150 }: {
  squad: ResultCardSquad;
  sources: ResultPosterCrestSources;
  size?: number;
}) {
  const primary = squadColour(squad.crest, "#1d7635");
  const plate = squad.crest ? crestPlate(squad.crest.primary) : "#eef3f0";
  const hasArt = squad.crest !== null && sources[resultPosterCrestKey(squad.crest)] !== undefined;
  return (
    <div style={{
      width: size,
      height: size,
      borderRadius: 999,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "#ffffff",
      border: "5px solid rgba(255,255,255,.72)",
      boxShadow: "0 12px 30px rgba(0,0,0,.24)",
    }}>
      <div style={{
        width: size * 0.86,
        height: size * 0.86,
        borderRadius: 999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: plate,
        color: primary,
        fontSize: Math.round(size * 0.28),
        fontWeight: 700,
      }}>
        {hasArt
          ? <CrestArt crest={squad.crest!} sources={sources} size={size * 0.78} />
          : initialsFor(squad.name)}
      </div>
    </div>
  );
}

export function ResultPoster({
  match,
  card,
  format,
  theme,
  dayLabel,
  kickoffTime,
  crestSources = {},
  appIconSrc,
}: ResultPosterProps) {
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
  const muted = dark ? "#aeb9b3" : "#596760";
  const panel = dark ? "#202a25" : "#ffffff";
  const divider = dark ? "#46504a" : "#a0a8a4";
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
      fontFamily: "Inter",
      fontWeight: 700,
    }}>
      <div style={{
        height: story ? 790 : 570,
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
          padding: story ? "72px 70px 52px" : "50px 62px 38px",
          color: "#ffffff",
          background: "linear-gradient(180deg, rgba(0,0,0,.08), rgba(0,0,0,.38))",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: 26, letterSpacing: 3 }}>BALLERS HQ</div>
            <div style={{ display: "flex", fontSize: 21, letterSpacing: 2 }}>FINAL WHISTLE</div>
          </div>
          <div style={{ display: "flex", flexGrow: 1, alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ width: away ? "38%" : "100%", display: "flex", flexDirection: "column", alignItems: away ? "flex-start" : "center", gap: 20 }}>
              <SquadMark squad={card.home} sources={crestSources} size={story ? 184 : 154} />
              <div style={{ display: "flex", fontSize: story ? 47 : 39, lineHeight: 1, maxWidth: 350 }}>{card.home.name}</div>
            </div>
            <div style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 220,
              backgroundColor: "rgba(12,18,15,.88)",
              border: "3px solid rgba(255,255,255,.82)",
              borderRadius: 999,
              padding: scored ? "18px 30px 22px" : "22px 30px",
              boxShadow: "0 12px 30px rgba(0,0,0,.24)",
            }}>
              {scored ? (
                <div style={{ display: "flex", fontSize: story ? 118 : 94, lineHeight: 0.9, letterSpacing: -6 }}>
                  {match.result!.homeScore}:{match.result!.awayScore}
                </div>
              ) : (
                <div style={{ display: "flex", fontSize: 31, letterSpacing: 3 }}>FULL TIME</div>
              )}
            </div>
            {away ? (
              <div style={{ width: "38%", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 20, textAlign: "right" }}>
                <SquadMark squad={away} sources={crestSources} size={story ? 184 : 154} />
                <div style={{ display: "flex", fontSize: story ? 47 : 39, lineHeight: 1, maxWidth: 350 }}>{away.name}</div>
              </div>
            ) : null}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 21 }}>
            <div style={{ display: "flex" }}>{dayLabel.toUpperCase()} · {kickoffTime.toUpperCase()}</div>
            <div style={{ display: "flex" }}>{match.venueName.toUpperCase()}</div>
          </div>
        </div>
      </div>

      <div style={{
        display: "flex",
        flexDirection: "column",
        flexGrow: 1,
        padding: story ? "64px 72px 60px" : "44px 62px 38px",
      }}>
        <div style={{ display: "flex", color: primary, fontSize: 21, letterSpacing: 4 }}>MATCH REPORT</div>
        <div style={{ display: "flex", fontSize: story ? 86 : 66, lineHeight: 0.96, letterSpacing: -3, marginTop: 20, maxWidth: 940 }}>
          {headline}
        </div>
        <div style={{
          display: "flex",
          gap: 22,
          marginTop: story ? 58 : 38,
          minHeight: story ? 0 : 176,
          flexGrow: story ? 1 : 0,
          marginBottom: story ? 48 : 0,
        }}>
          <div style={{
            width: card.mvp ? "31%" : "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            backgroundColor: panel,
            border: `2px solid ${divider}`,
            borderRadius: 22,
            padding: story ? "34px 34px" : "27px 30px",
          }}>
            <div style={{ display: "flex", color: muted, fontSize: 18, letterSpacing: 3 }}>PLAYED</div>
            <div style={{ display: "flex", fontSize: story ? 44 : 36, marginTop: 10 }}>
              {match.counts.checkedIn > 0 ? `${match.counts.checkedIn} players` : "Not recorded"}
            </div>
          </div>
          {card.mvp ? (
            <div style={{
              display: "flex",
              flexDirection: "column",
              flexGrow: 1,
              justifyContent: "center",
              backgroundColor: panel,
              border: `3px solid ${primary}`,
              borderRadius: 22,
              padding: story ? "34px 40px" : "27px 32px",
            }}>
              <div style={{ display: "flex", color: primary, fontSize: 18, letterSpacing: 3 }}>MATCH MVP</div>
              <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 10 }}>
                <div style={{ display: "flex", fontSize: story ? 48 : 38 }}>{card.mvp.name}</div>
                <div style={{ display: "flex", fontSize: story ? 70 : 54, lineHeight: 0.9 }}>{card.mvp.score}</div>
              </div>
              <div style={{ display: "flex", color: muted, fontSize: story ? 22 : 18, marginTop: 12 }}>
                Top rating · {card.mvp.raterCount} raters
              </div>
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", flexGrow: story ? 0 : 1 }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: `2px solid ${divider}`, paddingTop: story ? 34 : 26 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {appIconSrc ? <img src={appIconSrc} width={story ? 66 : 54} height={story ? 66 : 54} style={{ borderRadius: 14 }} alt="" /> : null}
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              <div style={{ display: "flex", fontSize: story ? 25 : 21 }}>BALLERS HQ</div>
              <div style={{ display: "flex", color: muted, fontSize: story ? 20 : 17 }}>made for the group chat</div>
            </div>
          </div>
          <div style={{ display: "flex", fontSize: story ? 24 : 21 }}>{new URL(SITE_URL).host}</div>
        </div>
      </div>
    </div>
  );
}
