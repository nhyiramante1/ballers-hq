import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/surfaces";

/**
 * No ball is called and none is open to you — the most important state this screen has,
 * because it is what a new account sees first and the product is worth nothing until
 * somebody calls a match.
 *
 * **The button is here now, and for one commit it deliberately was not.** CV-9 shipped this
 * panel with the action described in words but no control, because `/create` did not exist
 * and the landing page opens by arguing that a dead call-to-action is worse than no button
 * on a product whose pitch is that what it tells you is true. The route landed in CV-12 and
 * only this file's last block changed, which is what that shape was for.
 *
 * It keeps the full labelled action even though the home screen also carries a compact one
 * beside its heading. That is not redundancy to tidy up: a corner control is secondary by
 * construction, and this is the screen a brand-new account sees first — the one place the
 * primary action should be unmissable.
 */
export function FirstBallPanel() {
  return (
    <Panel accent className="p-6 sm:p-8">
      <span className="label-caps">No ball called</span>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
        Nobody has called one yet
      </h2>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-foreground-muted">
        Not a quiet week — an empty board. A match exists once someone names a pitch and a
        time, and everyone else answers it. Until then there is nothing for anyone to
        commit to, which is the exact problem this is here to fix.
      </p>
      <div className="mt-5 flex flex-col gap-4 border-t border-divider pt-5">
        <p className="text-sm leading-relaxed text-foreground-muted">
          Pick the pitch, the time and how many you need — everyone gets asked at once, and
          this page fills in as they answer.
        </p>
        <div>
          <Link href="/create">
            <Button size="lg">Call a match</Button>
          </Link>
        </div>
      </div>
    </Panel>
  );
}
