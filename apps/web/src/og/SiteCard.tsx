import { APP_NAME, APP_TAGLINE, SITE_URL } from "@campus-ball/shared/config";

function BallMark() {
  return (
    <svg width="42" height="42" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="46" fill="#77d787" />
      <g
        fill="none"
        stroke="#0f1612"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polygon points="50,28 70.93,43.2 62.93,67.8 37.07,67.8 29.07,43.2" />
        <line x1="50" y1="28" x2="50" y2="4" />
        <line x1="70.93" y1="43.2" x2="93.74" y2="35.79" />
        <line x1="62.93" y1="67.8" x2="77.04" y2="87.22" />
        <line x1="37.07" y1="67.8" x2="22.96" y2="87.22" />
        <line x1="29.07" y1="43.2" x2="6.26" y2="35.79" />
      </g>
    </svg>
  );
}

function PlayerDot({ left, top, shirt }: { left: number; top: number; shirt: number }) {
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        width: 44,
        height: 44,
        borderRadius: 22,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#77d787",
        border: "4px solid #eaf0ed",
        color: "#0f1612",
        fontSize: 18,
        fontWeight: 900,
        boxShadow: "0 5px 12px rgba(0,0,0,0.28)",
      }}
    >
      {shirt}
    </div>
  );
}

/** The site-wide Floodlit share card. Match links keep their live fixture card. */
export function SiteCard() {
  const host = new URL(SITE_URL).host;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        overflow: "hidden",
        backgroundColor: "#0f1612",
        color: "#eef3f0",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          background:
            "linear-gradient(112deg, rgba(119,215,135,0.09) 0%, rgba(15,22,18,0) 46%, rgba(119,215,135,0.13) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 620,
          height: 620,
          right: -210,
          top: -260,
          borderRadius: 310,
          display: "flex",
          border: "1px solid rgba(119,215,135,0.2)",
        }}
      />

      <div
        style={{
          width: 700,
          padding: "62px 28px 58px 64px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 15 }}>
          <BallMark />
          <div
            style={{
              display: "flex",
              color: "#b8c3bd",
              fontSize: 21,
              fontWeight: 800,
              letterSpacing: 4,
            }}
          >
            {APP_NAME.toUpperCase()} · PICKUP FOOTBALL
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              maxWidth: 650,
              fontSize: 76,
              lineHeight: 0.98,
              letterSpacing: -3.5,
              fontWeight: 900,
            }}
          >
            {APP_TAGLINE}
          </div>
          <div
            style={{
              display: "flex",
              maxWidth: 580,
              marginTop: 30,
              color: "#9ba8a1",
              fontSize: 29,
              lineHeight: 1.28,
              fontWeight: 500,
            }}
          >
            You pledge to play if enough people do. At ten, the match is on for everyone.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              display: "flex",
              backgroundColor: "#77d787",
              color: "#0f1612",
              borderRadius: 999,
              padding: "13px 25px",
              fontSize: 19,
              fontWeight: 900,
            }}
          >
            SEE WHO&rsquo;S IN
          </div>
          <div style={{ display: "flex", color: "#9ba8a1", fontSize: 20, fontWeight: 700 }}>
            {host}
          </div>
        </div>
      </div>

      <div
        style={{
          width: 500,
          padding: "55px 54px 55px 10px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: 418,
            height: 520,
            padding: "24px 24px 22px",
            display: "flex",
            flexDirection: "column",
            backgroundColor: "#eaf0ed",
            color: "#16221d",
            borderRadius: 34,
            border: "2px solid rgba(255,255,255,0.62)",
            boxShadow: "0 28px 60px rgba(0,0,0,0.42)",
            transform: "rotate(2deg)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", color: "#1d7635", fontSize: 13, fontWeight: 900, letterSpacing: 2 }}>
              MATCH IS ON
            </div>
            <div style={{ display: "flex", color: "#596760", fontSize: 12, fontWeight: 800 }}>
              SAT · 4:00 PM
            </div>
          </div>
          <div style={{ display: "flex", marginTop: 10, fontSize: 25, fontWeight: 900 }}>
            Phi Chi Field
          </div>

          <div style={{ display: "flex", gap: 6, marginTop: 17 }}>
            {Array.from({ length: 10 }, (_, index) => (
              <div
                key={index}
                style={{
                  display: "flex",
                  flex: 1,
                  height: 7,
                  borderRadius: 99,
                  backgroundColor: "#77d787",
                }}
              />
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "flex-end", gap: 30, marginTop: 12 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <div style={{ display: "flex", fontSize: 47, fontWeight: 900, lineHeight: 1 }}>10</div>
              <div style={{ display: "flex", color: "#596760", fontSize: 12, fontWeight: 900, letterSpacing: 1.5 }}>
                CONFIRMED
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6, paddingBottom: 4 }}>
              <div style={{ display: "flex", color: "#596760", fontSize: 29, fontWeight: 800 }}>~9</div>
              <div style={{ display: "flex", color: "#596760", fontSize: 11, fontWeight: 900, letterSpacing: 1.5 }}>
                LIKELY
              </div>
            </div>
          </div>

          <div
            style={{
              position: "relative",
              flex: 1,
              marginTop: 17,
              display: "flex",
              overflow: "hidden",
              borderRadius: 20,
              backgroundColor: "#184b32",
              border: "2px solid #4e8064",
            }}
          >
            <div
              data-pitch-line="halfway"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: "50%",
                height: 2,
                display: "flex",
                backgroundColor: "rgba(234,240,237,0.55)",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: 80,
                height: 80,
                marginLeft: -40,
                marginTop: -40,
                borderRadius: 40,
                display: "flex",
                border: "2px solid rgba(234,240,237,0.55)",
              }}
            />
            <div
              style={{
                position: "absolute",
                inset: 12,
                display: "flex",
                border: "2px solid rgba(234,240,237,0.42)",
                borderRadius: 8,
              }}
            />
            <PlayerDot left={35} top={43} shirt={7} />
            <PlayerDot left={158} top={55} shirt={10} />
            <PlayerDot left={278} top={43} shirt={9} />
            <PlayerDot left={92} top={154} shirt={4} />
            <PlayerDot left={222} top={154} shirt={6} />
            <PlayerDot left={158} top={246} shirt={1} />
          </div>
        </div>
      </div>
    </div>
  );
}
