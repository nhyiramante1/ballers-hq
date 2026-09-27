"use client";

import { moderationReportV19Schema, type ModerationReport } from "@campus-ball/shared";
import { APP_NAME } from "@campus-ball/shared/config";
import Link from "next/link";
import { useEffect, useState } from "react";

import { BallMark } from "@/components/brand/ball-mark";
import { Button } from "@/components/ui/button";

async function apiRequest(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(path, {
    ...init,
    headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body && typeof body === "object" && "message" in body
      ? String(body.message)
      : "The moderation request failed.";
    throw new Error(message);
  }
  return body;
}

export default function ModerationPage() {
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load(): Promise<void> {
      try {
        const loaded = moderationReportV19Schema.array().parse(
          await apiRequest("/api/moderation/reports"),
        );
        if (active) setReports(loaded);
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Could not load reports.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; };
  }, []);

  async function setStatus(report: ModerationReport, status: "reviewing" | "resolved" | "dismissed") {
    const resolutionNote = status === "reviewing"
      ? null
      : window.prompt("Optional internal resolution note")?.trim() || null;
    setPendingId(report.id);
    setError(null);
    try {
      const updated = moderationReportV19Schema.parse(await apiRequest(
        `/api/moderation/reports/${encodeURIComponent(report.id)}`,
        { method: "PATCH", body: JSON.stringify({ status, resolutionNote }) },
      ));
      setReports((current) => current.map((row) => row.id === updated.id ? updated : row));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the report.");
    } finally {
      setPendingId(null);
    }
  }

  async function suspend(report: ModerationReport) {
    if (report.targetType === "match") return;
    const reason = window.prompt(`Why is ${report.targetLabel} being suspended?`)?.trim();
    if (!reason) return;
    setPendingId(report.id);
    setError(null);
    const path = report.targetType === "user"
      ? `/api/moderation/users/${encodeURIComponent(report.targetId)}`
      : `/api/moderation/squads/${encodeURIComponent(report.targetId)}`;
    try {
      await apiRequest(path, { method: "PATCH", body: JSON.stringify({ suspended: true, reason }) });
      const updated = moderationReportV19Schema.parse(await apiRequest(
        `/api/moderation/reports/${encodeURIComponent(report.id)}`,
        { method: "PATCH", body: JSON.stringify({ status: "resolved", resolutionNote: `Suspended: ${reason}` }) },
      ));
      setReports((current) => current.map((row) => row.id === updated.id ? updated : row));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not suspend the target.");
      setPendingId(null);
    }
  }

  const active = reports.filter((report) => report.status === "open" || report.status === "reviewing");
  const closed = reports.filter((report) => report.status === "resolved" || report.status === "dismissed");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-8 px-5 py-8 text-foreground">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BallMark size={28} className="text-primary" />
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{APP_NAME}</p>
            <h1 className="text-3xl font-bold">Moderation queue</h1>
          </div>
        </div>
        <Link href="/" className="text-sm font-semibold text-foreground-muted hover:text-foreground">Home</Link>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-warning/60 bg-panel p-4 text-warning">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-foreground-muted">Loading reports…</p>
      ) : active.length === 0 ? (
        <div className="rounded-2xl border border-border bg-panel p-8 text-center">
          <h2 className="text-xl font-bold">Queue clear</h2>
          <p className="mt-2 text-foreground-muted">There are no open reports.</p>
        </div>
      ) : (
        <section className="grid gap-4" aria-label="Open reports">
          {active.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              pending={pendingId === report.id}
              onReview={() => { void setStatus(report, "reviewing"); }}
              onResolve={() => { void setStatus(report, "resolved"); }}
              onDismiss={() => { void setStatus(report, "dismissed"); }}
              onSuspend={() => { void suspend(report); }}
            />
          ))}
        </section>
      )}

      {closed.length > 0 && (
        <details className="rounded-2xl border border-border bg-panel p-5">
          <summary className="cursor-pointer font-bold">Closed reports ({closed.length})</summary>
          <div className="mt-4 grid gap-3">
            {closed.map((report) => (
              <div key={report.id} className="border-t border-divider pt-3 text-sm">
                <span className="font-semibold">{report.targetLabel}</span>
                <span className="ml-2 text-foreground-muted">{report.category.replaceAll("_", " ")} · {report.status}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </main>
  );
}

function ReportCard({
  report,
  pending,
  onReview,
  onResolve,
  onDismiss,
  onSuspend,
}: {
  report: ModerationReport;
  pending: boolean;
  onReview: () => void;
  onResolve: () => void;
  onDismiss: () => void;
  onSuspend: () => void;
}) {
  return (
    <article className="rounded-2xl border border-border bg-panel p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
            {report.targetType} · {report.category.replaceAll("_", " ")}
          </p>
          <h2 className="mt-1 text-xl font-bold">{report.targetLabel}</h2>
          <p className="mt-1 font-mono text-xs text-foreground-muted">{report.targetId}</p>
        </div>
        <span className="rounded-full bg-panel-raised px-3 py-1 text-xs font-bold uppercase tracking-wide">
          {report.status}
        </span>
      </div>
      <p className="mt-4 whitespace-pre-wrap text-sm text-foreground-muted">
        {report.details || "No additional details supplied."}
      </p>
      <p className="mt-3 text-xs text-foreground-muted">
        Submitted {new Date(report.createdAt).toLocaleString()}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {report.status === "open" && <Button size="sm" disabled={pending} onClick={onReview}>Review</Button>}
        {report.targetType !== "match" && (
          <Button size="sm" variant="danger" disabled={pending} onClick={onSuspend}>Suspend target</Button>
        )}
        <Button size="sm" variant="secondary" disabled={pending} onClick={onResolve}>Resolve</Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={onDismiss}>Dismiss</Button>
      </div>
    </article>
  );
}
