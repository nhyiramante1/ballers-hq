import Link from "next/link";
import { APP_NAME } from "@campus-ball/shared/config";

export function PublicFooter() {
  return (
    <footer className="mx-auto flex w-full max-w-5xl flex-col gap-3 border-t border-divider px-6 py-6 text-xs text-foreground-muted sm:flex-row sm:items-center sm:justify-between">
      {/*
        **The affiliation line belongs here, not only on the copyright page.** This footer is on the
        landing page, the beta page and every policy page — including the surfaces a stranger reaches
        from a shared match link, which is the moment somebody is most likely to assume this is an
        official university app. A disclaimer a reader has to go looking for is not a disclaimer.
      */}
      <div className="flex flex-col gap-1">
        <p>{APP_NAME} · campus football, organised</p>
        <p>Not affiliated with, endorsed by, or sponsored by Calvin University.</p>
      </div>
      <nav aria-label="Policies and support" className="flex flex-wrap gap-x-5 gap-y-2">
        <Link className="hover:text-foreground" href="/privacy">Privacy</Link>
        <Link className="hover:text-foreground" href="/support">Support</Link>
        <Link className="hover:text-foreground" href="/community-standards">Community standards</Link>
        <Link className="hover:text-foreground" href="/copyright">Copyright</Link>
      </nav>
    </footer>
  );
}
