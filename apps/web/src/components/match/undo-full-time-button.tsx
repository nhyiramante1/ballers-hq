"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { routes } from "@campus-ball/shared";
import { Button } from "@/components/ui/button";

export async function submitFullTimeUndo(matchId: string) {
  const response = await fetch(routes.undoFullTime(encodeURIComponent(matchId)), { method: "POST" });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw new Error(payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
      ? payload.message : "Could not undo Full time. Refresh and try again.");
  }
}

export function UndoFullTimeButton({ matchId, until }: { matchId: string; until: string }) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  async function undo() {
    setPending(true); setError(null);
    try { await submitFullTimeUndo(matchId); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not undo Full time"); }
    finally { setPending(false); }
  }
  return <div>
    {now < Date.parse(until) && <Button variant="secondary" disabled={pending} onClick={() => { void undo(); }}>
      {pending ? "Restoring…" : "Undo Full time"}
    </Button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
