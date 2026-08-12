// The `/config` subpath, not the package barrel: the barrel re-exports the zod
// contract, and ImageResponse has a 500KB budget covering JSX, CSS and fonts.
import { APP_NAME, SITE_URL } from "@campus-ball/shared/config";

export type MatchCardState = "filling" | "locked" | "at_risk";

export type MatchCardRole = {
  kind: "ball" | "cones" | "bibs";
  claimed: boolean;
};

export type MatchCardProps = {
  competition: string;
  venueName: string;
  dayLabel: string;
  kickoffTime: string;
  confirmedCount: number;
  state: MatchCardState;
  playersNeeded: number;
  roles: MatchCardRole[];
};

/**
 * The at-risk line deliberately does NOT name a number of people who dropped.
 * PublicMatch carries no such field, and the earlier version substituted
 * `playersNeeded` for it — so a match where 3 dropped and 2 are still needed would
 * have announced "2 DROPPED". This card is the thing people trust instead of the
 * group chat; it states only what we actually know.
 */
function statusText({
  state,
  playersNeeded,
}: Pick<MatchCardProps, "state" | "playersNeeded">): string {
  if (state === "locked") {
    return "MATCH IS ON";
  }

  if (state === "at_risk") {
    return `AT RISK — NEED ${playersNeeded} MORE`;
  }

  return `${playersNeeded} MORE TO LOCK`;
}

export function MatchCard(props: MatchCardProps) {
  const statusColor =
    props.state === "at_risk" ? "#ffb547" : props.state === "locked" ? "#b8ff5c" : "#f5f1df";
  const statusBackground = props.state === "at_risk" ? "#4a2415" : "#123f2d";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundColor: "#061c14",
        color: "#f5f1df",
        padding: "44px 52px 38px",
        fontFamily: "sans-serif",
        border: "12px solid #0d3526",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "2px solid #2b5a45",
          paddingBottom: 18,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 22,
              height: 22,
              display: "flex",
              borderRadius: 999,
              backgroundColor: "#b8ff5c",
              border: "5px solid #2b5a45",
            }}
          />
          <div
            style={{
              display: "flex",
              fontSize: 26,
              fontWeight: 800,
              letterSpacing: 4,
            }}
          >
            {props.competition.toUpperCase()}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            color: "#8fb39f",
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: 3,
          }}
        >
          {new URL(SITE_URL).host.toUpperCase()}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexGrow: 1,
          padding: "28px 0 24px",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            maxWidth: 700,
          }}
        >
          <div
            style={{
              display: "flex",
              color: "#b8ff5c",
              fontSize: 25,
              fontWeight: 800,
              letterSpacing: 4,
              marginBottom: 14,
            }}
          >
            NEXT FIXTURE
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 68,
              fontWeight: 900,
              lineHeight: 0.98,
              letterSpacing: -2,
              textTransform: "uppercase",
            }}
          >
            {props.venueName}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              color: "#c8d8ce",
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: 2,
              marginTop: 24,
            }}
          >
            {props.dayLabel.toUpperCase()}
            <div
              style={{
                width: 8,
                height: 8,
                display: "flex",
                borderRadius: 999,
                backgroundColor: "#b8ff5c",
                margin: "0 18px",
              }}
            />
            {props.kickoffTime.toUpperCase()}
          </div>
        </div>

        <div
          style={{
            minWidth: 275,
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              color: "#b8ff5c",
              fontSize: 154,
              fontWeight: 900,
              lineHeight: 0.8,
              letterSpacing: -8,
            }}
          >
            {props.confirmedCount}
          </div>
          <div
            style={{
              display: "flex",
              color: "#8fb39f",
              fontSize: 23,
              fontWeight: 800,
              letterSpacing: 4,
              marginTop: 22,
            }}
          >
            CONFIRMED
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "stretch",
          gap: 18,
        }}
      >
        <div
          style={{
            minWidth: 500,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: statusBackground,
            color: statusColor,
            border: `2px solid ${statusColor}`,
            borderRadius: 12,
            padding: "18px 24px",
            fontSize: 31,
            fontWeight: 900,
            letterSpacing: 3,
          }}
        >
          {statusText(props)}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "stretch",
            flexGrow: 1,
            gap: 10,
          }}
        >
          {props.roles.map((role) => (
            <div
              key={role.kind}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                flexGrow: 1,
                backgroundColor: role.claimed ? "#143d2c" : "#10271e",
                border: `2px solid ${role.claimed ? "#4d8468" : "#294b3a"}`,
                borderRadius: 12,
                padding: "10px 14px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  color: role.claimed ? "#f5f1df" : "#789485",
                  fontSize: 20,
                  fontWeight: 900,
                  letterSpacing: 2,
                }}
              >
                {role.kind.toUpperCase()}
              </div>
              <div
                style={{
                  display: "flex",
                  color: role.claimed ? "#b8ff5c" : "#ffb547",
                  fontSize: 14,
                  fontWeight: 800,
                  letterSpacing: 2,
                  marginTop: 5,
                }}
              >
                {role.claimed ? "CLAIMED" : "NEEDED"}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
