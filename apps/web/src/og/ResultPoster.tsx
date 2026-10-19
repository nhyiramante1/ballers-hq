import { latenessSummary, latenessDetails } from "@campus-ball/shared/rating";
import { CREST_COLOUR_HEX } from "@campus-ball/shared";
import { SITE_URL } from "@campus-ball/shared/config";
import { initialsFor } from "@campus-ball/shared/avatar";
import { crestPlate } from "@campus-ball/shared/squad";
import type { PublicMatch, SquadCrestChoice } from "@campus-ball/shared/contract";

import { headlineForCard, resultCardRating, type ResultCardData, type ResultCardSquad } from "@/server/match/result-card";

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

export function resultPosterSize(format: ResultPosterFormat): { width: 1080; height: 1120 | 1920 } {
  return format === "story" ? { width: 1080, height: 1920 } : { width: 1080, height: 1120 };
}

function squadColour(crest: SquadCrestChoice | null, fallback: string): string {
  return crest ? CREST_COLOUR_HEX[crest.primary] : fallback;
}

/**
 * The colour a squad's half of the poster is painted. **Black and white kits need a stand-in**
 * (owner, 2026-10-14: Jama Black Stars' half vanished into the dark base): pure black is the base,
 * and pure white cannot carry the white names and score. A charcoal and a mid grey keep the kit's
 * character while the band stays visible and legible in both themes.
 */
/** Kit colours for a squad-only game's two sides; black and white are toned like crest bands. */
const KIT_BAND: Record<string, string> = {
  green: "#1d7635", white: "#7c8784", blue: "#1a56db", red: "#b42318", yellow: "#a87f00", black: "#4a5058",
};

function bandColour(crest: SquadCrestChoice | null, fallback: string, kit?: string): string {
  if (kit && KIT_BAND[kit]) return KIT_BAND[kit];
  if (crest?.primary === "black") return "#4a5058";
  if (crest?.primary === "white") return "#7c8784";
  return squadColour(crest, fallback);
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
  const score = card.score;
  const scored = score !== null;
  const headline = headlineForCard(card, match.venueName).text;
  const title = card.title?.trim() || card.home.name;
  const titleSize = Math.min(story ? 47 : 39, Math.floor(900 / Math.max(1, title.length * 0.65)));
  const background = dark ? "#0f1612" : "#eaf0ed";
  const foreground = dark ? "#eef3f0" : "#16221d";
  const muted = dark ? "#aeb9b3" : "#596760";
  const divider = dark ? "#46504a" : "#a0a8a4";
  const primary = dark ? "#77d787" : "#1d7635";
  const homeColour = bandColour(card.home.crest, "#1d7635", card.home.kit);
  const awayColour = away ? bandColour(away.crest, "#1a56db", away.kit) : homeColour;
  // Reserve a two-line report budget on every feed card. Character count cannot predict
  // wrapping: even a short goalless line can otherwise push the footer off the canvas.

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
        height: story ? 940 : 550,
        display: "flex",
        position: "relative",
        overflow: "hidden",
        backgroundColor: background,
      }}>
        <div style={{
          position: "absolute",
          left: away ? "-12%" : "-8%",
          top: story ? -150 : -110,
          width: away ? "64%" : "116%",
          height: story ? 980 : 700,
          display: "flex",
          transform: "skewY(-7deg)",
          background: `linear-gradient(180deg, ${homeColour} 0%, ${homeColour} 61%, ${background} 100%)`,
        }} />
        {away ? <div style={{
          position: "absolute",
          right: "-12%",
          top: story ? -150 : -110,
          width: "64%",
          height: story ? 980 : 700,
          display: "flex",
          transform: "skewY(-7deg)",
          background: `linear-gradient(180deg, ${awayColour} 0%, ${awayColour} 61%, ${background} 100%)`,
        }} /> : null}
        <div style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "100%",
          height: "100%",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          padding: story ? "78px 70px 80px" : "50px 62px 66px",
          color: "#ffffff",
          background: `linear-gradient(180deg, rgba(0,0,0,.08) 0%, rgba(0,0,0,.18) 58%, ${background} 100%)`,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: 26, letterSpacing: 3 }}>BALLERS HQ</div>
            <div style={{ display: "flex", fontSize: 21, letterSpacing: 2 }}>FINAL WHISTLE</div>
          </div>
          {card.home.kit && <div style={{ display: 'flex', width: '100%', whiteSpace: 'nowrap', justifyContent: 'center', fontSize: titleSize, marginTop: 24 }}>{title}</div>}
          <div style={{ display: "flex", flexGrow: 1, flexDirection: away ? 'row' : 'column', gap: away ? 0 : 20, alignItems: "center", justifyContent: away ? "space-between" : 'center' }}>
            <div style={{ width: away ? "38%" : "100%", flexShrink: 0, display: "flex", flexDirection: "column", alignItems: away ? "flex-start" : "center", gap: 20 }}>
              <SquadMark squad={card.home} sources={crestSources} size={story ? 184 : 154} />
              <div style={{ display: "flex", fontSize: away ? story ? 47 : 39 : titleSize, lineHeight: 1,
                ...(away ? { maxWidth: 350 } : { maxWidth: '100%', width: '100%', justifyContent: 'center', whiteSpace: 'nowrap' as const }) }}>{away ? card.home.name : title}</div>
            </div>
            <div style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 220,
              flexShrink: 0,
              backgroundColor: "rgba(12,18,15,.88)",
              border: "3px solid rgba(255,255,255,.82)",
              borderRadius: 999,
              padding: scored ? "18px 30px 22px" : "22px 30px",
              boxShadow: "0 12px 30px rgba(0,0,0,.24)",
              transform: `translateY(${away ? story ? -34 : -30 : 0}px)`,
            }}>
              {score ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                  <div style={{ display: "flex", fontSize: story ? 118 : 94, lineHeight: 0.9, letterSpacing: -6 }}>
                    {score.home}:{score.away}
                  </div>
                  <div style={{ display: "flex", fontSize: story ? 20 : 17, letterSpacing: 3, color: score.pending ? "#f6c453" : "#cfd8d3" }}>
                    {score.pending ? "PENDING" : "FULL TIME"}
                  </div>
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
          {/* The band has faded into the base by this row, so the light theme needs dark text here. */}
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 21, color: dark ? "#ffffff" : foreground }}>
            <div style={{ display: "flex" }}>{dayLabel.toUpperCase()} · {kickoffTime.toUpperCase()}</div>
            <div style={{ display: "flex" }}>{match.venueName.toUpperCase()}</div>
          </div>
        </div>
      </div>

      <div style={{
        display: "flex",
        flexDirection: "column",
        flexGrow: 1,
        padding: story ? "58px 72px 60px" : "34px 62px 38px",
      }}>
        <div style={{ display: "flex", color: primary, fontSize: 21, letterSpacing: 4 }}>MATCH REPORT</div>
        <div style={{ display: story ? "flex" : "block", ...(!story ? { lineClamp: 2 } : {}), fontSize: story ? 94 : Math.min(66, Math.floor(1800 / Math.max(1, headline.length * 0.6))), lineHeight: 0.96, letterSpacing: -3, marginTop: 20, maxWidth: 940 }}>
          {headline}
        </div>
        <div style={{
          display: "flex",
          gap: story ? 46 : 34,
          marginTop: story ? 66 : 42,
          marginBottom: story ? 52 : 0,
        }}>
          {!card.ratingsRevealed ? (
            <div style={{
              flexGrow: 1.35,
              flexBasis: 0,
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              borderTop: `2px solid ${primary}`,
              paddingTop: story ? 30 : 24,
              gap: 7,
            }}>
              <div style={{ display: "flex", color: primary, fontSize: 17, letterSpacing: 3 }}>RATINGS ARE OPEN</div>
              <div style={{ display: "flex", fontSize: story ? 31 : 26 }}>Rate your teammates</div>
              <div style={{ display: "flex", color: muted, fontSize: story ? 20 : 17 }}>Open the match in Ballers HQ to rate and vote</div>
            </div>
          ) : null}
          {card.ratingsRevealed && !card.mvp ? (
            <div style={{
              flexGrow: 1.35,
              flexBasis: 0,
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              borderTop: `2px solid ${divider}`,
              paddingTop: story ? 30 : 24,
              gap: 7,
            }}>
              <div style={{ display: "flex", color: muted, fontSize: 17, letterSpacing: 3 }}>MATCH MVP</div>
              <div style={{ display: "flex", fontSize: story ? 31 : 26 }}>Not enough ratings yet</div>
              <div style={{ display: "flex", color: muted, fontSize: story ? 20 : 17 }}>Rate your teammates to name one next time</div>
            </div>
          ) : null}
          {card.mvp ? (
            <div style={{
              flexGrow: 1.35,
              flexBasis: 0,
              minWidth: 0,
              display: "flex",
              alignItems: "center",
              borderTop: `2px solid ${primary}`,
              paddingTop: story ? 30 : 24,
              gap: story ? 22 : 17,
            }}>
              <div style={{
                width: story ? 64 : 54,
                height: story ? 64 : 54,
                flexShrink: 0,
                borderRadius: 999,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: dark ? "#24342b" : "#ffffff",
                color: primary,
                fontSize: story ? 30 : 25,
              }}>★</div>
              <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, gap: 7 }}>
                <div style={{ display: "flex", color: primary, fontSize: 17, letterSpacing: 3 }}>MATCH MVP</div>
                <div style={{ display: story ? "flex" : "block", ...(!story ? { lineClamp: 2 } : {}), fontSize: story ? 37 : 31 }}>{card.mvp.name}</div>
                <div style={{ display: "flex", color: muted, fontSize: story ? 20 : 17 }}>
                  {card.mvp.voted ? "Voted by the squad" : `Top rating · ${card.mvp.raterCount} raters`}
                </div>
                {latenessSummary(card.mvp.adjustment) && <div style={{display:"flex",fontSize:story?22:18,lineHeight:1.2}}>{latenessSummary(card.mvp.adjustment)}</div>}
                {latenessDetails(card.mvp.adjustment) && <div style={{display:"flex",fontSize:story?18:15,lineHeight:1.2}}>{latenessDetails(card.mvp.adjustment)}</div>}
              </div>
              {resultCardRating(card.mvp) !== null ? (
                <div style={{ display: "flex", flexShrink: 0, marginLeft: "auto", fontSize: story ? 62 : 51, lineHeight: 0.9 }}>{resultCardRating(card.mvp)}</div>
              ) : null}
            </div>
          ) : null}
          <div style={{
            flexGrow: 1,
            flexBasis: 0,
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            borderTop: `2px solid ${divider}`,
            paddingTop: story ? 30 : 24,
            gap: story ? 22 : 17,
          }}>
            <div style={{
              width: story ? 64 : 54,
              height: story ? 64 : 54,
              flexShrink: 0,
              borderRadius: 999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: dark ? "#202a25" : "#ffffff",
              color: muted,
              fontSize: story ? 30 : 25,
            }}>✓</div>
            <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, gap: 7 }}>
              <div style={{ display: "flex", color: muted, fontSize: 17, letterSpacing: 3 }}>PLAYED</div>
              <div style={{ display: "flex", fontSize: story ? 29 : 25 }}>Players took part</div>
              <div style={{ display: "flex", color: muted, fontSize: story ? 20 : 17 }}>Checked in or vouched for</div>
            </div>
            <div style={{ display: "flex", flexShrink: 0, marginLeft: "auto", fontSize: story ? 62 : 51, lineHeight: 0.9 }}>
              {card.playedCount > 0 ? card.playedCount : "-"}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexGrow: story ? 1 : 0, minHeight: story ? 0 : 36 }} />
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
