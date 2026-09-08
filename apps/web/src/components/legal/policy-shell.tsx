import Link from "next/link";
import { APP_NAME } from "@campus-ball/shared/config";
import type { ReactNode } from "react";

import { BallMark } from "@/components/brand/ball-mark";
import { PitchBackdrop } from "@/components/brand/pitch-backdrop";
import { PublicFooter } from "./public-footer";

/**
 * `updated` defaults to the date the original three policies took effect, so they keep saying what
 * they have always said. A page written later passes its own — a shared constant would have made
 * every page claim a revision date none of them actually had.
 */
export function PolicyShell({ eyebrow, title, intro, updated = "August 22, 2026", children }: {
  eyebrow: string;
  title: string;
  intro: string;
  updated?: string;
  children: ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col">
      <PitchBackdrop className="pointer-events-none fixed inset-0 -z-10 h-full w-full text-border opacity-[0.24]" />
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5">
          <BallMark size={26} className="text-primary" />
          <span className="text-sm font-bold uppercase tracking-[0.2em]">{APP_NAME}</span>
        </Link>
        <nav aria-label="Policies" className="hidden gap-4 text-sm text-foreground-muted sm:flex">
          <Link className="hover:text-foreground" href="/privacy">Privacy</Link>
          <Link className="hover:text-foreground" href="/support">Support</Link>
          <Link className="hover:text-foreground" href="/community-standards">Standards</Link>
          <Link className="hover:text-foreground" href="/copyright">Copyright</Link>
        </nav>
      </header>
      <main className="mx-auto flex w-full max-w-[68ch] flex-1 flex-col gap-10 px-6 pb-20 pt-8 text-[1.035rem] leading-[1.72] text-foreground">
        <header className="flex flex-col gap-4 border-b border-divider pb-8">
          <p className="label-caps">{eyebrow}</p>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{title}</h1>
          <p className="text-lg text-foreground-muted">{intro}</p>
          <p className="text-sm text-foreground-muted">Effective and last updated: {updated}</p>
        </header>
        <div className="flex flex-col gap-9">{children}</div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PolicySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}
