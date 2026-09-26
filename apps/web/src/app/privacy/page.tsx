import type { Metadata } from "next";
import { APP_NAME } from "@campus-ball/shared/config";

import { PolicySection, PolicyShell } from "@/components/legal/policy-shell";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: `How ${APP_NAME} collects, uses, shares, retains, and deletes information.`,
};

export default function PrivacyPage() {
  return (
    <PolicyShell
      eyebrow="Privacy"
      title="Privacy policy"
      intro={`This explains what ${APP_NAME} records, why it is needed, what becomes public, and what happens when you delete your account.`}
    >
      <PolicySection title="Information you provide">
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li><strong>Account identity:</strong> your sign-in provider identifier, name, email address, verification status, and profile image supplied by Apple or Google.</li>
          <li><strong>Football profile:</strong> your account name, optional football nickname, preferred positions, shirt number, Snapchat handle, notification preference, rating, and attendance summary.</li>
          <li><strong>Squads and matches:</strong> squad membership and invitations; match venue, time, notes and team settings; RSVPs, lineups, roles, check-ins, attendance, ratings, and vouches.</li>
          <li><strong>Guest information:</strong> a guest name and, when supplied, Snapchat handle, shirt number, and preferred position. A host must approve a public guest before they count as confirmed.</li>
          <li><strong>Safety information:</strong> reports, their category and details, a snapshot of the reported name, blocks, review status, and moderation actions.</li>
          <li><strong>Feedback:</strong> feedback or bug-report text, app version, platform, submission time, and your account when you are signed in.</li>
        </ul>
      </PolicySection>

      <PolicySection title="Location and check-in">
        <p>
          Check-in uses coordinates you submit during the check-in window to measure your distance
          from the match venue. Raw latitude and longitude are used for that request and are not
          saved in the database. The audit record keeps the rounded distance, reported accuracy,
          venue radius, check-in time, and whether distance enforcement was bypassed for testing.
        </p>
        <p><strong>{APP_NAME} does not request or use background location.</strong></p>
      </PolicySection>

      <PolicySection title="Device and technical information">
        <p>
          The service keeps authentication sessions, which may include IP address and user-agent,
          and standard hosting logs may record request time, route, device/browser information,
          errors, and network address. If you enable notifications, the service stores the native
          device push token, platform, and last-seen time. The app does not include advertising or
          behavioral analytics SDKs. Feedback pacing stores a keyed one-way token derived from your
          account or request address; the feedback record does not retain the raw address.
        </p>
      </PolicySection>

      <PolicySection title="What is public or shared with other players">
        <p>
          Squad search exposes a squad name, handle, and member count. A public match link can be
          opened without signing in and shows the venue area, kickoff, match status and
          counts, participant display names, member profile images, positive reliability marks,
          optional shirt/position details, and claimed equipment roles. Do not put private or
          sensitive information in names, squad names, match notes, or guest details.
        </p>
        <p>
          Signed-in squad members see the fuller squad roster and match record needed to organise
          games, including reliability, attendance, positions, ratings, and lineup assignments.
          Blocking hides the people involved from discovery and roster identity where possible;
          existing match counts and historical records may remain with identity masked.
        </p>
      </PolicySection>

      <PolicySection title="How information is used">
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>Authenticate accounts and keep sessions secure.</li>
          <li>Organise squads, matches, attendance, lineups, ratings, and reminders.</li>
          <li>Show truthful turnout and reliability information to the people organising a match.</li>
          <li>Send match notifications when enabled.</li>
          <li>Prevent abuse, investigate reports, enforce blocks, and suspend harmful accounts or squads.</li>
          <li>Review feedback, reproduce reported bugs, and improve the product.</li>
          <li>Diagnose failures, protect the service, and meet legal obligations.</li>
        </ul>
        <p>{APP_NAME} does not sell personal information.</p>
      </PolicySection>

      <PolicySection title="Service providers">
        <p>Information is processed only as needed to run the service:</p>
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li><strong>Apple and Google</strong> provide sign-in identity; Apple also delivers iOS notifications through APNs.</li>
          <li><strong>Vercel</strong> hosts the website and API and processes request and deployment logs.</li>
          <li><strong>Neon</strong> hosts the production PostgreSQL database.</li>
          <li><strong>Upstash QStash</strong> schedules callbacks for match reminders and rating reveal jobs using limited match identifiers and timing data.</li>
        </ul>
        <p>
          Expo libraries are used to build the mobile app and obtain the native device token, but
          runtime notifications are sent directly through Apple rather than the Expo Push relay.
        </p>
      </PolicySection>

      <PolicySection title="Retention and account deletion">
        <p>
          Active account and match information is kept while the account and service operate.
          There is not currently a fixed automatic deletion schedule for match, safety, or audit
          records. Moderation reports may be retained to document abuse and enforcement. Product
          feedback may be retained while it remains useful for support and product history.
        </p>
        <p>
          You can delete your account inside <strong>Profile → Account → Delete account</strong>.
          Deletion immediately removes sign-in connections, sessions, push tokens, profile image,
          Snapchat handle, memberships, and identifying account/profile names. Historical match,
          attendance, rating, and event records are retained under “Former player” so other
          players’ completed match history remains accurate. Hosted future matches are transferred
          to an eligible member or cancelled.
        </p>
      </PolicySection>

      <PolicySection title="Choices and safety controls">
        <p>
          You can edit profile fields and turn match notifications off in Account. You can report
          a player from their player card, report a squad from the Squad tab, and block another
          player. For deletion questions or a privacy concern, use the current contact method on
          the <a className="font-semibold text-primary underline" href="/support">Support page</a>.
        </p>
      </PolicySection>

      <PolicySection title="Children and changes">
        <p>
          {APP_NAME} is intended for college and adult pickup-football groups and is not
          directed to children under 13. If information from a child is believed to have been
          submitted, contact support. Material policy changes will be posted here with a new
          effective date.
        </p>
      </PolicySection>
    </PolicyShell>
  );
}
