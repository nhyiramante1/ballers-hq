import { APP_NAME } from "@campus-ball/shared/config";
import { MatchCard, type MatchCardProps } from "@/og/MatchCard";

const sharedFixture = {
  competition: APP_NAME,
  venueName: "Sarbah Field",
  dayLabel: "Sat 15 Aug",
  kickoffTime: "4:00 PM",
  roles: [
    { kind: "ball", claimed: true },
    { kind: "cones", claimed: true },
    { kind: "bibs", claimed: false },
  ],
} satisfies Pick<
  MatchCardProps,
  "competition" | "venueName" | "dayLabel" | "kickoffTime" | "roles"
>;

const fixtures: Array<{ label: string; card: MatchCardProps }> = [
  {
    label: "Filling",
    card: {
      ...sharedFixture,
      confirmedCount: 8,
      state: "filling",
      playersNeeded: 2,
    },
  },
  {
    label: "Locked",
    card: {
      ...sharedFixture,
      confirmedCount: 10,
      state: "locked",
      playersNeeded: 0,
    },
  },
  {
    label: "At risk",
    card: {
      ...sharedFixture,
      confirmedCount: 8,
      state: "at_risk",
      playersNeeded: 2,
    },
  },
];

export default function OgPreviewPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 48,
        backgroundColor: "#020b08",
        color: "#f5f1df",
        padding: "48px 24px 80px",
        fontFamily: "var(--font-geist-sans), sans-serif",
      }}
    >
      <header style={{ width: 1200, display: "flex", flexDirection: "column", gap: 8 }}>
        <p style={{ margin: 0, color: "#b8ff5c", fontSize: 14, letterSpacing: 3 }}>
          DEV / OG PREVIEW
        </p>
        <h1 style={{ margin: 0, fontSize: 36 }}>Campus Ball share cards</h1>
        <p style={{ margin: 0, color: "#8fb39f", fontSize: 17 }}>
          Production dimensions: 1200 × 630
        </p>
      </header>

      {fixtures.map(({ label, card }) => (
        <section key={label} style={{ width: 1200, display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0, color: "#c8d8ce", fontSize: 18, letterSpacing: 2 }}>
            {label.toUpperCase()}
          </h2>
          <div style={{ width: 1200, height: 630, display: "flex" }}>
            <MatchCard {...card} />
          </div>
        </section>
      ))}
    </main>
  );
}
