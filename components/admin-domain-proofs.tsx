"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  LoaderCircle,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  CALIBRATION_EXAMS,
  type CalibrationDomain,
} from "@/lib/calibration-catalog";
import {
  DOMAIN_PROOF_STATUS_LABELS,
  type DomainProofFileMeta,
  type DomainProofStatus,
} from "@/lib/assessment-gates";
import { mapCalibrationDomainToBadgeId } from "@/lib/verification-badges";
import { VerificationBadge } from "./verification-badge";

export interface AdminDomainProofRow {
  id: string;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  hasPhoto: boolean;
  applicantResumeName: string | null;
  domain: CalibrationDomain;
  credentialTitle: string;
  proofSummary: string;
  supportingUrl: string;
  status: DomainProofStatus;
  reviewerNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  files: DomainProofFileMeta[];
}

function formatManila(iso: string) {
  return new Date(iso).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  });
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "AC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdminDomainProofs({
  initialProofs,
}: {
  initialProofs: AdminDomainProofRow[];
}) {
  const router = useRouter();
  const [proofs, setProofs] = useState<AdminDomainProofRow[]>(initialProofs);
  const [filter, setFilter] = useState<"all" | DomainProofStatus>("pending");
  const [notesById, setNotesById] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialProofs.map((p) => [p.id, p.reviewerNotes ?? ""])),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [brokenPhotos, setBrokenPhotos] = useState<Record<string, boolean>>({});

  const counts = {
    all: proofs.length,
    pending: proofs.filter((p) => p.status === "pending").length,
    needs_revision: proofs.filter((p) => p.status === "needs_revision").length,
    approved: proofs.filter((p) => p.status === "approved").length,
    rejected: proofs.filter((p) => p.status === "rejected").length,
  };

  const visible =
    filter === "all" ? proofs : proofs.filter((p) => p.status === filter);

  async function decide(
    proofId: string,
    status: "approved" | "needs_revision" | "rejected",
  ) {
    const reviewerNotes = (notesById[proofId] ?? "").trim();
    if (status !== "approved" && reviewerNotes.length < 5) {
      toast.error(
        "Add brief feedback (at least 5 characters) before requesting revision or rejecting.",
      );
      return;
    }

    setBusyId(proofId);
    try {
      const res = await fetch(`/api/admin/domain-proofs/${proofId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reviewerNotes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update proof.");

      setProofs((prev) =>
        prev.map((p) =>
          p.id === proofId
            ? {
                ...p,
                status: data.proof.status,
                reviewerNotes: data.proof.reviewerNotes,
                reviewedAt: data.proof.reviewedAt,
                updatedAt: data.proof.updatedAt,
              }
            : p,
        ),
      );
      toast.success(
        status === "approved"
          ? "Proof approved — domain exam unlocked for applicant."
          : `Marked as ${DOMAIN_PROOF_STATUS_LABELS[status]}.`,
      );
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update proof.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter proof submissions">
        {(
          [
            ["pending", `Pending (${counts.pending})`],
            ["needs_revision", `Needs revision (${counts.needs_revision})`],
            ["approved", `Approved (${counts.approved})`],
            ["rejected", `Rejected (${counts.rejected})`],
            ["all", `All (${counts.all})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
            className={`button small ${filter === key ? "" : "secondary"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty-state">
          <h2>No {filter === "all" ? "" : DOMAIN_PROOF_STATUS_LABELS[filter].toLowerCase() + " "}domain proofs</h2>
          <p>
            Submissions for Medical &amp; Clinical and Legal &amp; Compliance
            proof review appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {visible.map((p) => {
            const busy = busyId === p.id;
            return (
              <article key={p.id} className="panel grid gap-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 border border-[var(--line-strong)] bg-gradient-to-br from-[#2f7bff] to-[#0a3594] text-white flex items-center justify-center font-bold">
                      {p.hasPhoto && !brokenPhotos[p.applicantId] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/admin/applicants/${p.applicantId}/photo`}
                          alt={`${p.applicantName} photo`}
                          className="w-full h-full object-cover"
                          onError={() =>
                            setBrokenPhotos((prev) => ({
                              ...prev,
                              [p.applicantId]: true,
                            }))
                          }
                        />
                      ) : (
                        initialsFor(p.applicantName)
                      )}
                    </div>
                    <VerificationBadge
                      variant="token"
                      kind="domain"
                      id={mapCalibrationDomainToBadgeId(p.domain)}
                      tier={
                        p.status === "approved"
                          ? "verified_specialist"
                          : "locked"
                      }
                      size={48}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-base">{p.applicantName}</strong>
                        <span
                          className={`status-badge ${
                            p.status === "approved"
                              ? "shortlisted"
                              : p.status === "pending"
                                ? "attempt-needs_review"
                                : "attempt-failed"
                          }`}
                        >
                          {DOMAIN_PROOF_STATUS_LABELS[p.status]}
                        </span>
                      </div>
                      <p className="text-sm text-muted m-0">
                        {p.applicantEmail} ·{" "}
                        <strong>{CALIBRATION_EXAMS[p.domain].shortTitle}</strong>{" "}
                        · Updated {formatManila(p.updatedAt)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-2 text-sm">
                  <div>
                    <span className="text-muted">Claimed credential: </span>
                    <strong>{p.credentialTitle}</strong>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                    <p className="m-0 whitespace-pre-wrap">{p.proofSummary}</p>
                  </div>
                  {p.supportingUrl ? (
                    <div>
                      <a
                        href={p.supportingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-link inline-flex items-center gap-1.5"
                      >
                        {p.supportingUrl}{" "}
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    </div>
                  ) : null}
                </div>

                {p.files.length > 0 ? (
                  <div className="grid gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                      Attached proof files ({p.files.length})
                    </span>
                    <div className="flex flex-wrap gap-3">
                      {p.files.map((f) => {
                        const isImage = f.mimeType.startsWith("image/");
                        const fileUrl = `/api/domain-proofs/files/${f.id}`;
                        return (
                          <a
                            key={f.id}
                            href={fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2.5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] p-2 pr-3 hover:border-[var(--primary)] transition-colors max-w-[280px]"
                          >
                            {isImage ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={fileUrl}
                                alt={f.fileName}
                                className="w-12 h-12 rounded-lg object-cover border border-[var(--line)] shrink-0"
                              />
                            ) : (
                              <span className="w-12 h-12 rounded-lg bg-[var(--primary-soft)] text-[var(--primary-ink)] flex items-center justify-center shrink-0">
                                <FileText size={20} aria-hidden="true" />
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="block text-sm font-medium truncate">
                                {f.fileName}
                              </span>
                              <span className="block text-xs text-muted">
                                {formatBytes(f.sizeBytes)} · Open{" "}
                                <ExternalLink size={11} className="inline" aria-hidden="true" />
                              </span>
                            </span>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <div className="grid gap-3 pt-2 border-t border-[var(--line)]">
                  <div className="field">
                    <label htmlFor={`note-${p.id}`}>
                      Reviewer feedback (required for revision or rejection)
                    </label>
                    <input
                      id={`note-${p.id}`}
                      value={notesById[p.id] ?? ""}
                      onChange={(e) =>
                        setNotesById((prev) => ({
                          ...prev,
                          [p.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional note on approval; explain what is needed when requesting revision."
                      maxLength={1000}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => decide(p.id, "approved")}
                      className="button small"
                    >
                      {busy ? (
                        <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 size={14} aria-hidden="true" />
                      )}
                      Approve &amp; unlock exam
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => decide(p.id, "needs_revision")}
                      className="button small secondary"
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      Request revision
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => decide(p.id, "rejected")}
                      className="button small secondary text-[var(--danger)]"
                    >
                      <XCircle size={14} aria-hidden="true" />
                      Reject
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
