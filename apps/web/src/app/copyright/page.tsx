import type { Metadata } from "next";
import { APP_NAME } from "@campus-ball/shared/config";

import { PolicySection, PolicyShell } from "@/components/legal/policy-shell";

export const metadata: Metadata = {
  title: "Copyright",
  description: `Who owns the ${APP_NAME} app, who owns what players write in it, and how to report infringement.`,
};

/**
 * **Written 2026-08-25, and it is not the same page as Community standards.**
 *
 * Standards says what conduct is *not allowed*. This says **who owns what** — a question the site
 * had never answered despite the product running almost entirely on things players write: squad
 * names, match notes, guest names, ratings and reports. Apple does not require it for a free app
 * with no subscriptions, so this exists because the gap was real rather than because a form asked.
 *
 * **The affiliation disclaimer lives here and in the footer**, not only here. A statement a reader
 * has to go looking for is not a disclaimer; the footer is on every public page including the
 * shared match links strangers open, which is exactly where someone might first assume the app is
 * an official university one.
 */
export default function CopyrightPage() {
  return (
    <PolicyShell
      eyebrow="Legal"
      title="Copyright"
      updated="September 26, 2026"
      intro={`Who owns ${APP_NAME}, who owns what you write in it, and what to do if you think something here infringes your rights.`}
    >
      <PolicySection title={`The app itself`}>
        <p>
          {APP_NAME} — its software, design, artwork, name and written content — is owned by its
          creator and protected by copyright. You may use the app to organise and play football.
          You may not copy, sell, redistribute, or reverse engineer it, or present it as your own.
        </p>
      </PolicySection>

      <PolicySection title="What you write stays yours">
        <p>
          Squad names, match notes, guest names, nicknames, ratings and reports are yours. Using the
          app does not transfer ownership of them.
        </p>
        <p>
          To run the service we need permission to store what you write and show it to the people it
          was meant for — your squad, the players in a match, and anyone opening a match link you
          chose to share. That permission is limited to operating {APP_NAME} and lasts while the
          content is in the app. We do not sell it, license it to anyone else, or use it to
          advertise.
        </p>
        <p>
          Delete your account and the content tied to your identity goes with it. A limited,
          anonymised match record can remain where other people&rsquo;s history depends on it — the{" "}
          <a className="font-semibold text-primary underline" href="/privacy">Privacy policy</a>{" "}
          sets out exactly what survives and why.
        </p>
      </PolicySection>

      <PolicySection title="Do not post what is not yours">
        <p>
          Only put content in {APP_NAME} that you have the right to use. That includes team names,
          crests, logos and images. Content that infringes somebody else&rsquo;s rights can be
          removed, and repeat infringement can end an account — the same enforcement described in
          the{" "}
          <a className="font-semibold text-primary underline" href="/community-standards">
            Community standards
          </a>.
        </p>
      </PolicySection>

      <PolicySection title="Reporting infringement">
        <p>
          If you believe something in {APP_NAME} infringes your copyright, get in touch through the{" "}
          <a className="font-semibold text-primary underline" href="/support">Support page</a> and
          include: what the work is, where in the app it appears, enough detail to find it, how to
          contact you, and a statement that you believe the use is unauthorised and that what you
          have told us is accurate.
        </p>
        <p>
          Reports are handled the same way as any other: reviewed against the content and its
          context, and acted on where the claim holds. Do not submit false claims.
        </p>
      </PolicySection>

      <PolicySection title="Not affiliated with Calvin University">
        <p>
          {APP_NAME} is an independent app made by a student. It is{" "}
          <strong>not affiliated with, endorsed by, or sponsored by Calvin University</strong>, and
          it is not an official university service. {APP_NAME} is a standalone pickup-football
          service; its name does not claim a connection to any school or institution.
        </p>
        <p>
          All university names, trademarks and logos belong to their owners. This app uses none of
          them.
        </p>
      </PolicySection>
    </PolicyShell>
  );
}
