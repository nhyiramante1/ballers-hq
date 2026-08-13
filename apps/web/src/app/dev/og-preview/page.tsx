import { APP_NAME } from "@campus-ball/shared/config";
import { MatchCard, type MatchCardProps } from "@/og/MatchCard";

const sharedFixture = {
  competition: APP_NAME,
  venueName: "Phi Chi Field",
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
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-12 px-6 pb-24 pt-12">
      <header className="flex flex-col gap-2">
        <p className="label-caps text-primary">Dev / OG preview</p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {APP_NAME} share cards
        </h1>
        <p className="text-foreground-muted">
          Rendered at production dimensions, 1200 × 630. These are what land in the
          Snapchat group.
        </p>
      </header>

      {fixtures.map(({ label, card }) => (
        <section key={label} className="flex flex-col gap-3">
          <h2 className="label-caps">{label}</h2>
          {/* The card is a fixed 1200px artefact; scroll it inside its own box rather
              than letting the page scroll sideways. */}
          <div className="overflow-x-auto rounded-2xl border border-divider bg-panel/50 p-3">
            <div className="flex h-[630px] w-[1200px]">
              <MatchCard {...card} />
            </div>
          </div>
        </section>
      ))}
    </main>
  );
}
