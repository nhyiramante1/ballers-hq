"use client";

import { useEffect, useState } from "react";
import { TIMEZONE } from "@campus-ball/shared/config";
import { useRouter } from "next/navigation";
import type { RoleKind, TeamMode } from "@campus-ball/shared";
import { createMatchInput } from "@campus-ball/shared/contract";
import type { Squad, Venue } from "@campus-ball/shared/contract";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/surfaces";
import {
  DEFAULT_KICKOFF_TIME,
  defaultKickoffDate,
  kickoffIso,
  matchEndsLabel,
} from "@/view-models/create-match";

const ROLE_OPTIONS: RoleKind[] = ["ball", "cones", "bibs"];
// Owner, 2026-09-29: auto-balance first and default; "draft" had no captains' pick behind it.
const TEAM_OPTIONS: TeamMode[] = ["auto", "none"];

const TEAM_LABELS: Record<TeamMode, string> = {
  none: "Pick sides myself",
  draft: "Captains pick",
  auto: "Auto-balance",
};

/**
 * Calling a ball, from a desk.
 *
 * The field set is `apps/mobile/src/app/create.tsx`'s, deliberately — those decisions were
 * made once and are not reopened here. What changes is what the platform gives you: native
 * `date` and `time` inputs replace the mobile screen's free-text `YYYY-MM-DD` and
 * `4:00 PM` fields, so there is no format to mistype and no parser to disagree with.
 *
 * One layout lesson is carried across rather than the layout itself. On mobile a single
 * `field` style did double duty and made the venue list — the only field taller than a
 * line — squeeze the kickoff inputs beneath it. Here every field is a plain block and the
 * two-column pairs are their own grid, so no rule has to mean two things at once.
 */
export function CreateMatchForm() {
  const router = useRouter();
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [venuesFailed, setVenuesFailed] = useState(false);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [squads, setSquads] = useState<Squad[] | null>(null);
  const [squadsFailed, setSquadsFailed] = useState(false);
  const [squadId, setSquadId] = useState<string | null>(null);
  const [kickoffDate, setKickoffDate] = useState(defaultKickoffDate);
  const [kickoffTime, setKickoffTime] = useState(DEFAULT_KICKOFF_TIME);
  const [durationMin, setDurationMin] = useState("90");
  const [minPlayers, setMinPlayers] = useState("10");
  const [maxPlayers, setMaxPlayers] = useState("14");
  const [teamMode, setTeamMode] = useState<TeamMode>("auto");
  // The organiser usually brings the ball; nothing is required unless chosen (owner, 2026-09-29).
  const [requiredRoles, setRequiredRoles] = useState<RoleKind[]>([]);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // No venue is pre-selected. It decides where people physically go and which check-in
  // radius applies, and the seeded three sit from 300m to several miles apart — a quietly
  // pre-filled one is the field a host is most likely to skim past and get wrong.
  useEffect(() => {
    let active = true;
    fetch("/api/venues")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("venues"))))
      // `apiResponse` returns the payload directly — there is no `data` envelope to unwrap.
      .then((body: Venue[]) => active && setVenues(body))
      .catch(() => active && setVenuesFailed(true));
    return () => {
      active = false;
    };
  }, []);

  /**
   * **CV-99. The squad decides two things, and this form used to send neither.**
   *
   * It decides **who gets notified** — the server refuses rather than guessing, so a host in two
   * squads was told *"Choose which squad is calling this ball"* by a screen with no chooser — and
   * it decides **which wall clock the typed kickoff means**, which is the half that silently
   * stored a wrong instant for any squad outside the default zone.
   *
   * **Preselected only at exactly one squad.** With two or more the host picks, deliberately:
   * `97587e9` settled that a silent first-squad guess is not acceptable, and the server enforces
   * it. This screen now agrees with the server instead of walking into its refusal.
   */
  useEffect(() => {
    let active = true;
    fetch("/api/squads")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("squads"))))
      .then((body: Squad[]) => {
        if (!active) return;
        setSquads(body);
        if (body.length === 1) setSquadId(body[0]?.id ?? null);
      })
      .catch(() => active && setSquadsFailed(true));
    return () => {
      active = false;
    };
  }, []);

  /**
   * **The selected squad's zone — CV-99b, and this is the line that was storing a wrong instant.**
   *
   * The host types a wall-clock time and means it in **their squad's** zone. Converting it through
   * a hardcoded default meant an Accra squad's 4:00 PM was stored as 20:00Z and read back to them
   * as 8:00 PM: four hours wrong, with nothing on screen saying so. `time/index.ts` records this
   * project shipping that exact bug once already.
   *
   * The fallback is only ever used before the squad list has loaded or when the account has no
   * squad — in both cases `submit` refuses before anything is stored, so no kickoff is ever
   * converted through a zone nobody chose.
   */
  const selectedSquad = squads?.find((squad) => squad.id === squadId) ?? null;
  const zone = selectedSquad?.timezone ?? TIMEZONE;
  const kickoffAt = kickoffIso(kickoffDate, kickoffTime, zone);
  const endsAt = matchEndsLabel(kickoffAt, durationMin, zone);

  const toggleRole = (role: RoleKind) =>
    setRequiredRoles((current) =>
      current.includes(role) ? current.filter((item) => item !== role) : [...current, role],
    );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setServerError(null);

    // Before the venue check, because the squad decides who this reaches and which clock the
    // kickoff below is read in. Refusing here rather than letting the server refuse means the
    // host is told by the screen that can actually fix it.
    if (squadId === null) {
      setIssues({ squadId: "Choose which squad is calling this ball." });
      return;
    }
    if (venueId === null) {
      setIssues({ venueId: "Pick where you are playing." });
      return;
    }
    if (kickoffAt === null) {
      setIssues({ kickoffAt: "Pick a real date and time." });
      return;
    }
    const duration = Number(durationMin);
    if (!Number.isInteger(duration) || duration <= 0) {
      setIssues({ durationMin: "Match length must be a whole number of minutes." });
      return;
    }
    const maximum = maxPlayers.trim() === "" ? null : Number(maxPlayers);
    const minimum = Number(minPlayers);
    if (maximum !== null && maximum < minimum) {
      setIssues({ maxPlayers: "Maximum players cannot be lower than players to lock." });
      return;
    }

    const parsed = createMatchInput.safeParse({
      squadId,
      venueId,
      kickoffAt,
      durationMin: duration,
      minPlayers: minimum,
      maxPlayers: maximum,
      teamMode,
      requiredRoles,
      title: title.trim() === "" ? null : title.trim(),
      notes: notes.trim() === "" ? null : notes.trim(),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        next[key] ??= issue.message;
      }
      setIssues(next);
      return;
    }

    setIssues({});
    setPending(true);
    try {
      const response = await fetch("/api/matches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!response.ok) {
        // Errors are `{ error, message }`; the server's own message is more specific than
        // anything this screen could invent, so it is shown rather than replaced.
        const body: { message?: string } | null = await response.json().catch(() => null);
        throw new Error(body?.message ?? "Could not call this ball.");
      }
      const created: { slug?: string } = await response.json();
      // Straight to the match rather than back to the home screen: the host's next act is
      // to share it, and the poster page is the thing they share.
      router.push(created.slug ? `/m/${created.slug}` : "/");
      router.refresh();
    } catch (cause) {
      setServerError(cause instanceof Error ? cause.message : "Could not call this ball.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-8" noValidate>
      {/*
        CV-99. Rendered even when there is exactly one squad, following CV-95's Call Ball
        reasoning rather than its Squad-tab reasoning: on a viewing surface a one-option switcher
        is a stranded control, but here it is the only thing naming **which squad this ball is
        for**, and that decides who gets notified. At one squad it is a label, not a chooser.
      */}
      <Field label="Which squad" error={issues.squadId}>
        {squadsFailed ? (
          <p className="text-sm text-warning">Could not load your squads. Try again in a moment.</p>
        ) : squads === null ? (
          <p className="text-sm text-foreground-muted">Loading your squads…</p>
        ) : squads.length === 0 ? (
          <p className="text-sm text-warning">Join a squad before calling a ball.</p>
        ) : (
          <div role="radiogroup" aria-label="Squad" className="flex flex-col gap-2">
            {squads.map((squad) => (
              <button
                type="button"
                key={squad.id}
                role="radio"
                aria-checked={squad.id === squadId}
                onClick={() => setSquadId(squad.id)}
                className={[
                  "flex flex-col items-start gap-0.5 rounded-xl border px-4 py-3 text-left transition-colors",
                  squad.id === squadId
                    ? "border-primary bg-panel-raised"
                    : "border-border bg-panel hover:border-primary/60",
                ].join(" ")}
              >
                <span className="text-[0.9375rem] font-semibold">{squad.name}</span>
                {/* The zone is shown, not merely used. The kickoff typed below is read in it,
                    and a host calling a ball for a squad in another country should be able to
                    see which clock they are typing in rather than infer it. */}
                <span className="text-sm text-foreground-muted">Kickoff times in {squad.timezone}</span>
              </button>
            ))}
          </div>
        )}
      </Field>

      <Field label="Where" error={issues.venueId}>
        {venuesFailed ? (
          <p className="text-sm text-warning">Could not load the pitches. Try again in a moment.</p>
        ) : venues === null ? (
          <p className="text-sm text-foreground-muted">Loading pitches…</p>
        ) : (
          <div role="radiogroup" aria-label="Venue" className="flex flex-col gap-2">
            {venues.map((venue) => (
              <button
                type="button"
                key={venue.id}
                role="radio"
                aria-checked={venue.id === venueId}
                onClick={() => setVenueId(venue.id)}
                className={[
                  "flex flex-col items-start gap-0.5 rounded-xl border px-4 py-3 text-left transition-colors",
                  venue.id === venueId
                    ? "border-primary bg-panel-raised"
                    : "border-border bg-panel hover:border-primary/60",
                ].join(" ")}
              >
                {/* Body size, not the uppercase label style the pills use: a pitch has a
                    proper name and PHI CHI FIELD shouts it. */}
                <span className="text-[0.9375rem] font-semibold">{venue.name}</span>
                <span className="text-sm text-foreground-muted">{venue.area}</span>
              </button>
            ))}
          </div>
        )}
      </Field>

      <Field label="Match title (optional)" error={issues.title}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={60}
          placeholder="e.g. Friday under the lights"
          className={inputClass}
        />
      </Field>

      {/*
        CV-48. The date and the time are two inputs composing ONE instant, and validation
        produces one key for it — `issues.kickoffAt`. Passing that key to both `Field`s
        rendered the same sentence twice, which is what the owner saw on a real build.

        So the message lives once, beneath the pair it actually describes, and both inputs
        point at it with `aria-describedby`. That is not decoration: taking the error out of
        the two `<label>`s would otherwise have cost the association a screen reader relies
        on, trading a visual duplicate for an invisible regression.

        The region renders whether or not there is an error, for two reasons. An `aria-live`
        node has to be in the DOM *before* the text arrives or the announcement is missed,
        and a slot that is always present is countable — `create-match-form.test.tsx` asserts
        there is exactly one, so re-introducing a second error render fails a test rather
        than waiting for someone's device.

        **The wrapper is load-bearing, not tidying** — Claude New's review finding. The form
        is `flex flex-col gap-8`, and flex `gap` applies between adjacent items whatever their
        size, so an always-present `<p>` as a direct child would add a permanent 2rem band
        between this row and "How long" on every render. Not the element's height — an empty
        `<p>` has no line box — but its being a flex item at all. Grouping the pair into one
        child gives the form a single item here and keeps the message `gap-2` from the inputs
        it describes.
      */}
      <div className="flex flex-col gap-2">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date">
            <input
              type="date"
              value={kickoffDate}
              onChange={(e) => setKickoffDate(e.target.value)}
              className={inputClass}
              aria-describedby={KICKOFF_ERROR_ID}
              aria-invalid={issues.kickoffAt ? true : undefined}
            />
          </Field>
          <Field label="Kickoff">
            <input
              type="time"
              value={kickoffTime}
              onChange={(e) => setKickoffTime(e.target.value)}
              className={inputClass}
              aria-describedby={KICKOFF_ERROR_ID}
              aria-invalid={issues.kickoffAt ? true : undefined}
            />
          </Field>
        </div>
        <p id={KICKOFF_ERROR_ID} role="status" aria-live="polite" className="text-sm text-warning">
          {issues.kickoffAt ?? ""}
        </p>
      </div>

      <Field label="How long (minutes)" error={issues.durationMin} hint={endsAt}>
        <input
          inputMode="numeric"
          value={durationMin}
          onChange={(e) => setDurationMin(e.target.value)}
          className={inputClass}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Players to lock" error={issues.minPlayers}>
          <input
            inputMode="numeric"
            value={minPlayers}
            onChange={(e) => setMinPlayers(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Maximum (optional)" error={issues.maxPlayers}>
          <input
            inputMode="numeric"
            value={maxPlayers}
            onChange={(e) => setMaxPlayers(e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>

      <Field label="Teams" error={issues.teamMode}>
        <div className="flex flex-wrap gap-2">
          {TEAM_OPTIONS.map((mode) => (
            <Chip
              key={mode}
              label={TEAM_LABELS[mode]}
              selected={teamMode === mode}
              onClick={() => setTeamMode(mode)}
            />
          ))}
        </div>
      </Field>

      <Field
        label="Someone has to bring"
        error={issues.requiredRoles}
        hint="A match cannot lock until every one of these is claimed."
      >
        <div className="flex flex-wrap gap-2">
          {ROLE_OPTIONS.map((role) => (
            <Chip
              key={role}
              label={role}
              selected={requiredRoles.includes(role)}
              onClick={() => toggleRole(role)}
            />
          ))}
        </div>
      </Field>

      <Field label="Notes (optional)" error={issues.notes}>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className={`${inputClass} h-auto py-3`}
        />
      </Field>

      {serverError ? (
        <Panel className="border-warning/40 p-4">
          <p className="text-sm text-warning">{serverError}</p>
        </Panel>
      ) : null}

      <div>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Calling ball…" : "Call the ball"}
        </Button>
      </div>
    </form>
  );
}

/**
 * The single home for the kickoff error, referenced by both inputs' `aria-describedby`.
 *
 * A constant rather than a literal repeated three times, because the whole defect CV-48
 * records is one message wired to more than one place — spelling the id out at each use
 * is the same mistake one level down, and a typo in any of the three would silently break
 * the association without changing anything visible.
 */
const KICKOFF_ERROR_ID = "kickoff-error";

const inputClass =
  "h-11 w-full rounded-xl border border-border bg-panel px-4 text-[0.9375rem] text-foreground " +
  "outline-none transition-colors focus:border-primary";

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string | null;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="label-caps">{label}</span>
      {children}
      {hint ? <span className="text-sm text-foreground-muted">{hint}</span> : null}
      {error ? <span className="text-sm text-warning">{error}</span> : null}
    </label>
  );
}

function Chip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={[
        // Height, not padding: a chip whose label is one short word still has to be a
        // legal target, and padding alone is how the mobile tab bar ended up at 31pt.
        "h-11 rounded-full border px-4 text-sm capitalize transition-colors",
        selected
          ? "border-primary bg-panel-raised text-primary"
          : "border-border bg-panel text-foreground-muted hover:border-primary/60",
      ].join(" ")}
    >
      {label}
    </button>
  );
}
