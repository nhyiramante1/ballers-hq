import type { Metadata } from "next";

import { SUPPORT_EMAIL } from "@campus-ball/shared/config";

import { PolicySection, PolicyShell } from "@/components/legal/policy-shell";

export const metadata: Metadata = {
  title: "Support",
  description: "Help, safety reporting, account deletion, and beta feedback for Calvin Ballers.",
};

export default function SupportPage() {
  return (
    <PolicyShell
      eyebrow="Help"
      title="Support"
      intro="Start with the route that matches the problem. Safety reports belong in the app; beta defects belong in TestFlight feedback."
    >
      <PolicySection title="Beta support">
        <p>
          In the TestFlight app, open Calvin Ballers and choose <strong>Send Beta Feedback</strong>.
          You can also take a screenshot while testing and use the TestFlight feedback prompt.
          Include what you tapped, what happened, what you expected, and whether retrying changed it.
        </p>
      </PolicySection>
      <PolicySection title="Report abuse or block someone">
        <p>
          Open a player card and choose <strong>Report player</strong> or <strong>Block player</strong>.
          From the Squad tab, choose <strong>Report this squad</strong>. Reports are tied to your
          signed-in account and enter the moderation queue. If anyone is in immediate danger,
          contact local emergency services rather than waiting for an in-app review.
        </p>
        <p>
          Read the <a className="font-semibold text-primary underline" href="/community-standards">Community standards</a>
          {" "}for the conduct and enforcement rules.
        </p>
      </PolicySection>
      <PolicySection title="Account and privacy">
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>Edit your account name, football nickname, Snapchat handle, shirt number, positions, and notification setting from Profile → Account.</li>
          <li>Delete the account from Profile → Account → Delete account. Deletion is immediate and cannot be reversed.</li>
          <li>Read what deletion removes and what anonymised match history remains in the <a className="font-semibold text-primary underline" href="/privacy">Privacy policy</a>.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Common fixes">
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li><strong>Sign-in returned to the browser:</strong> return to Calvin Ballers and try once more; report the provider and exact screen if it repeats.</li>
          <li><strong>No notifications:</strong> enable Match notifications in Account and allow notifications in iPhone Settings.</li>
          <li><strong>A shared link stays inside Snapchat or Instagram:</strong> tap the highlighted open-in-browser icon shown on the match page, then tap Open in Calvin Ballers.</li>
          <li><strong>Check-in is refused:</strong> it opens 30 minutes before kickoff and closes when the scheduled match ends.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Contact the developer">
        <p>
          Email{" "}
          <a className="font-semibold text-primary underline" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>
          . Include “Calvin Ballers” and enough detail to identify the account, squad, or match —
          the squad name and the match date are usually enough.
        </p>
        <p>
          The developer also keeps a site at{" "}
          <a className="font-semibold text-primary underline" href="https://nhyiramante.com">nhyiramante.com</a>.
        </p>
      </PolicySection>
    </PolicyShell>
  );
}
