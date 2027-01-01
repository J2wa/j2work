"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { EmailedIntakeSummary } from "@/lib/recruiter-resolution";

type JobOption = { id: string; title: string };

const statusLabels: Record<EmailedIntakeSummary["status"], string> = {
  pending: "Pending review",
  manual_review: "Manual review required",
  resolved: "Resolved to applicant",
  invitation_prepared: "Invitation prepared",
  rejected: "Rejected",
};

function shortId(id: string): string {
  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

function formatManila(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return (
    new Date(parsed).toLocaleString("en-PH", {
      timeZone: "Asia/Manila",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }) + " PHT"
  );
}

export function AdminIntakeClient({
  initialItems,
  jobs,
}: {
  initialItems: EmailedIntakeSummary[];
  jobs: JobOption[];
}) {
  const router = useRouter();
  const [items, setItems] = useState<EmailedIntakeSummary[]>(initialItems);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const [confirmInviteId, setConfirmInviteId] = useState<string | null>(null);
  const [resolveTargets, setResolveTargets] = useState<Record<string, string>>({});
  const [resolveChecks, setResolveChecks] = useState<Record<string, boolean>>({});

  async function refreshList() {
    const res = await fetch("/api/recruiter/emailed-applications?limit=50", {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = (await res.json()) as { items?: EmailedIntakeSummary[] };
    if (Array.isArray(data.items)) setItems(data.items);
  }

  async function recordIntake(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRecording(true);
    setError("");
    const f = new FormData(e.currentTarget);
    const payload = {
      externalMessageRef: String(f.get("externalMessageRef") || "").trim(),
      senderEmail: String(f.get("senderEmail") || "").trim(),
      claimedName: String(f.get("claimedName") || "").trim(),
      claimedPhone: String(f.get("claimedPhone") || "").trim(),
      jobId: String(f.get("jobId") || "").trim(),
      submittedResumeRef: String(f.get("submittedResumeRef") || "").trim(),
      submittedResumeName: String(f.get("submittedResumeName") || "").trim(),
    };
    const formEl = e.currentTarget;
    try {
      const res = await fetch("/api/recruiter/emailed-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not record intake.");
      toast.success("Emailed application intake recorded.");
      formEl.reset();
      await refreshList();
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not record emailed intake.",
      );
    } finally {
      setRecording(false);
    }
  }

  async function resolveItem(item: EmailedIntakeSummary) {
    const applicantId = (
      resolveTargets[item.id] ?? item.candidateApplicantIds[0] ?? ""
    ).trim();
    if (!applicantId) {
      setError("Enter or select an existing applicant ID.");
      return;
    }
    const manualReviewConfirmed = Boolean(resolveChecks[item.id]);
    if (item.status === "manual_review" && !manualReviewConfirmed) {
      setError(
        "Confirm independent identity verification before resolving a manual-review item.",
      );
      return;
    }
    setBusyId(item.id);
    setError("");
    try {
      const res = await fetch(
        `/api/recruiter/emailed-applications/${encodeURIComponent(item.id)}/resolve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ applicantId, manualReviewConfirmed }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not resolve intake.");
      toast.success("Resolved to existing applicant. Separate application preserved.");
      await refreshList();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resolution failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function prepareInvitation(itemId: string) {
    setConfirmInviteId(null);
    setBusyId(itemId);
    setError("");
    try {
      const res = await fetch(
        `/api/recruiter/emailed-applications/${encodeURIComponent(itemId)}/prepare-invitation`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not prepare intake invitation.");
      }
      toast.success("Intake invitation prepared (mock delivery only).");
      await refreshList();
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not prepare invitation.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-6">
      <div>
        <span className="eyebrow">Recruiter Operations · P3</span>
        <h1>Emailed application intake</h1>
        <p className="text-muted text-sm mt-1">
          Resolving emailed applications preserves separate application records
          and résumé versions and never grants employment or project access.
        </p>
      </div>

      {error && (
        <p role="alert" className="error-box">
          {error}
        </p>
      )}

      <details className="panel">
        <summary className="cursor-pointer font-semibold">
          Record emailed application
        </summary>
        <form className="grid gap-4 sm:grid-cols-2 mt-4" onSubmit={recordIntake}>
          <label className="field">
            <span>External message reference</span>
            <input name="externalMessageRef" required placeholder="msg_ref_001" />
          </label>
          <label className="field">
            <span>Sender email</span>
            <input name="senderEmail" type="email" required placeholder="applicant@example.invalid" />
          </label>
          <label className="field">
            <span>Claimed full name</span>
            <input name="claimedName" required placeholder="Jane Applicant" />
          </label>
          <label className="field">
            <span>Claimed phone (optional)</span>
            <input name="claimedPhone" placeholder="+63 900 000 0000" />
          </label>
          <label className="field">
            <span>Job role</span>
            {jobs.length > 0 ? (
              <select name="jobId" required>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
            ) : (
              <input name="jobId" required placeholder="job_id" />
            )}
          </label>
          <label className="field">
            <span>Submitted résumé filename</span>
            <input name="submittedResumeName" required placeholder="resume-v2.pdf" />
          </label>
          <label className="field sm:col-span-2">
            <span>Private résumé reference (https:// or local-fixture://)</span>
            <input
              name="submittedResumeRef"
              required
              placeholder="local-fixture://resumes/sample.pdf"
            />
          </label>
          <div className="sm:col-span-2">
            <button className="button primary" disabled={recording}>
              {recording ? "Recording…" : "Record intake reference"}
            </button>
          </div>
        </form>
      </details>

      {items.length === 0 ? (
        <div className="panel text-sm text-muted">
          No emailed application intakes recorded yet.
        </div>
      ) : (
        items.map((item) => {
          const open =
            item.status === "pending" || item.status === "manual_review";
          const jobTitle =
            jobs.find((j) => j.id === item.jobId)?.title || shortId(item.jobId);
          return (
            <section key={item.id} className="panel grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>{item.claimedName}</strong>{" "}
                  <span className="text-muted text-sm">
                    · {item.senderEmailNormalized}
                  </span>
                </div>
                <span
                  className="status-badge"
                  data-status={
                    item.status === "manual_review"
                      ? "reviewing"
                      : item.status === "resolved"
                        ? "shortlisted"
                        : item.status === "rejected"
                          ? "not_selected"
                          : "submitted"
                  }
                >
                  {statusLabels[item.status]}
                </span>
              </div>
              <p className="text-sm">
                Job: <strong>{jobTitle}</strong> · Résumé:{" "}
                {item.submittedResumeName} · Ref:{" "}
                <code>{item.externalMessageRef}</code>
              </p>
              <p className="text-xs text-muted">
                Recorded {formatManila(item.createdAt)}
                {item.matchReason ? ` · Match note: ${item.matchReason}` : ""}
              </p>
              {item.candidateApplicantIds.length > 0 && (
                <p className="text-xs">
                  Candidate IDs:{" "}
                  {item.candidateApplicantIds.map((cid) => (
                    <code key={cid} className="mr-2">
                      {cid}
                    </code>
                  ))}
                </p>
              )}
              {item.resolvedApplicationId && (
                <p className="text-xs text-[var(--success)]">
                  Resolved applicant <code>{item.resolvedApplicantId}</code> ·
                  Application <code>{item.resolvedApplicationId}</code> · Résumé
                  version <code>{item.resolvedResumeVersionId}</code>
                </p>
              )}
              {item.preparedInvitationId && (
                <p className="text-xs text-[var(--primary-ink)]">
                  Prepared invitation <code>{item.preparedInvitationId}</code>
                </p>
              )}
              {open && (
                <div className="grid gap-3 border-t border-[var(--line)] pt-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="field">
                      <span>Existing applicant ID</span>
                      <input
                        value={
                          resolveTargets[item.id] ??
                          item.candidateApplicantIds[0] ??
                          ""
                        }
                        onChange={(e) =>
                          setResolveTargets((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="Applicant UUID"
                      />
                    </label>
                    <button
                      type="button"
                      className="button primary small"
                      disabled={busyId === item.id}
                      onClick={() => void resolveItem(item)}
                    >
                      Resolve to existing applicant
                    </button>
                    {confirmInviteId !== item.id && (
                      <button
                        type="button"
                        className="button secondary small"
                        disabled={busyId === item.id}
                        onClick={() => setConfirmInviteId(item.id)}
                      >
                        Prepare intake invitation
                      </button>
                    )}
                  </div>
                  {item.status === "manual_review" && (
                    <label className="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={Boolean(resolveChecks[item.id])}
                        onChange={(e) =>
                          setResolveChecks((prev) => ({
                            ...prev,
                            [item.id]: e.target.checked,
                          }))
                        }
                      />
                      <span>
                        I independently verified this applicant identity (never
                        trusting email address alone).
                      </span>
                    </label>
                  )}
                  {confirmInviteId === item.id && (
                    <div className="border border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--ink)] rounded-md p-3 flex flex-wrap items-center gap-3">
                      <span className="text-sm flex-1">
                        Prepare a single-use mock intake invitation to{" "}
                        {item.senderEmailNormalized}? No employment or project
                        access is granted.
                      </span>
                      <button
                        type="button"
                        className="button primary small"
                        disabled={busyId === item.id}
                        onClick={() => void prepareInvitation(item.id)}
                      >
                        Confirm invitation
                      </button>
                      <button
                        type="button"
                        className="button secondary small"
                        onClick={() => setConfirmInviteId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
