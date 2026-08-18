import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SessionNav } from "@/components/auth/session-nav";
import { SquadSurface } from "@/components/squad/squad-surface";
import { loadMySquads } from "@/lib/my-squads";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Squads" };

/**
 * Squads on the web — CV-68, and the half the mobile surface shipped without.
 *
 * `claude-og/squad-surface` gave the phone search, join and create and said in its own commit
 * that web having no squad page at all meant the job was half done. This is the other half, and
 * it is deliberately a small page: the four routes and the contract were already shared, so what
 * was missing was a surface rather than a feature.
 *
 * **Signed-out visitors are redirected rather than shown a browsable list**, matching `/create`.
 * Squad search is global by design — a stranger sees every squad — but joining one is the point
 * of the page, and that needs a session. A version of this screen that lists squads you cannot
 * join is a directory, which is not what was asked for.
 *
 * **Your squads are rendered on the server** so the first paint is already correct; the client
 * half only moves the list when you change it. Both halves order with the same `orderMySquads`.
 */
export default async function SquadsPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const squads = await loadMySquads(session.user.id);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Squads</h1>
        <SessionNav session={session} />
      </div>
      <SquadSurface initialSquads={squads} />
    </main>
  );
}
