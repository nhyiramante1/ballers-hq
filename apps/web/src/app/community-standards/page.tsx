import type { Metadata } from "next";
import { APP_NAME } from "@campus-ball/shared/config";

import { PolicySection, PolicyShell } from "@/components/legal/policy-shell";

export const metadata: Metadata = {
  title: "Community standards",
  description: `The conduct expected from every ${APP_NAME} player and squad.`,
};

export default function CommunityStandardsPage() {
  return (
    <PolicyShell
      eyebrow="Safety"
      title="Community standards"
      intro="Make it easier for people to play football together. Do not use the app to make someone unsafe, unwelcome, or unable to take part."
    >
      <PolicySection title="Respect people">
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>No harassment, bullying, threats, stalking, intimidation, or encouragement of violence.</li>
          <li>No hateful or degrading content aimed at protected characteristics.</li>
          <li>No sexual harassment or unwanted sexual content.</li>
          <li>Do not publish another person’s private information or use the app to pressure them off-platform.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Be authentic and useful">
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>Do not impersonate another person, create deceptive squads, or misrepresent who is attending.</li>
          <li>No spam, scams, automated account creation, malicious links, or repeated unwanted invitations.</li>
          <li>Use names, squad names, match notes, and guest details for organising football—not abuse or advertising.</li>
          <li>Do not manipulate check-ins, attendance, ratings, or reports.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Play safely">
        <p>
          Follow venue rules, use reasonable care, and do not arrange illegal or knowingly unsafe
          activity. Match hosts organise a game; they are not emergency services, security, or
          medical staff. Contact local emergency services when someone is in immediate danger.
        </p>
      </PolicySection>
      <PolicySection title="Report and block">
        <p>
          Report a player from their player card or report a squad from the Squad tab. Include the
          clearest useful details you can. Blocking stops direct squad invitations and hides the
          people involved from discovery and roster identity where possible. Do not submit false
          or retaliatory reports.
        </p>
      </PolicySection>
      <PolicySection title="Enforcement">
        <p>
          Reports are reviewed with their category, details, reported-name snapshot, relevant
          product records, and prior enforcement. Depending on severity and context, {APP_NAME}
          may refuse content, warn or restrict a participant, suspend an account, or
          suspend a squad. Serious or repeated conduct may lead to permanent removal. Safety and
          legal obligations can require retaining a limited audit record after other identity
          information is deleted.
        </p>
        <p>
          If you believe enforcement was mistaken, use the contact method on the
          {" "}<a className="font-semibold text-primary underline" href="/support">Support page</a>
          {" "}and include enough information to identify the account or squad.
        </p>
      </PolicySection>
    </PolicyShell>
  );
}
