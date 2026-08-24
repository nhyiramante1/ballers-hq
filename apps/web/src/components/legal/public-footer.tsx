import Link from "next/link";
import { APP_NAME } from "@campus-ball/shared/config";

export function PublicFooter() {
  return (
    <footer className="mx-auto flex w-full max-w-5xl flex-col gap-3 border-t border-divider px-6 py-6 text-xs text-foreground-muted sm:flex-row sm:items-center sm:justify-between">
      <p>{APP_NAME} · campus football, organised</p>
      <nav aria-label="Policies and support" className="flex flex-wrap gap-x-5 gap-y-2">
        <Link className="hover:text-foreground" href="/privacy">Privacy</Link>
        <Link className="hover:text-foreground" href="/support">Support</Link>
        <Link className="hover:text-foreground" href="/community-standards">Community standards</Link>
      </nav>
    </footer>
  );
}
