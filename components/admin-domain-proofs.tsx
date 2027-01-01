"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  LoaderCircle,
  RotateCcw,
  Search,
  X,
  XCircle,
  ZoomIn,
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

const FEEDBACK_PRESETS = [
  {
    label: "Document blurry",
    text: "Document is blurry or unreadable — please upload a clearer copy.",
  },
  {
    label: "Name mismatch",
    text: "Name on credential does not match your profile name.",
  },
  {
    label: "Add supporting proof",
    text: "Please attach clearer supporting proof (redacted license, hospital/firm ID, diploma, or public registry link).",
  },
] as const;

function formatManila(iso: string) {
  return new Date(iso).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  });
}

function formatShortManila(iso: string) {
  return new Date(iso).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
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

function PdfBlobPreview({
  fileId,
  fileName,
  fileUrl,
}: {
  fileId: string;
  fileName: string;
  fileUrl: string;
}) {
  const [state, setState] = useState<{
    fileId: string;
    url: string | null;
    failed: boolean;
  }>({ fileId: "", url: null, failed: false });

  useEffect(() => {
    const controller = new AbortController();
    let createdUrl: string | null = null;

    async function load() {
      try {
        const res = await fetch(fileUrl, { signal: controller.signal });
        if (!res.ok) throw new Error("Failed to load PDF");
        const bytes = await res.arrayBuffer();
        if (controller.signal.aborted) return;
        const blob = new Blob([bytes], { type: "application/pdf" });
        createdUrl = URL.createObjectURL(blob);
        setState({ fileId, url: createdUrl, failed: false });
      } catch {
        if (!controller.signal.aborted) {
          setState({ fileId, url: null, failed: true });
        }
      }
    }

    void load();
    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [fileId, fileUrl]);

  if (state.fileId !== fileId) {
    return (
      <div className="proof-viewer-empty">
        <LoaderCircle size={20} className="animate-spin text-[var(--primary-ink)]" aria-hidden="true" />
        <span>Loading encrypted PDF preview…</span>
      </div>
    );
  }

  if (state.failed || !state.url) {
    return (
      <div className="proof-viewer-empty">
        <FileText size={22} aria-hidden="true" />
        <span>Inline preview unavailable for this PDF.</span>
        <a
          href={fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="button small secondary"
        >
          Open PDF in new tab <ExternalLink size={13} aria-hidden="true" />
        </a>
      </div>
    );
  }

  return (
    <iframe
      src={state.url}
      title={fileName}
      className="proof-pdf-frame"
    />
  );
}

export function AdminDomainProofs({
  initialProofs,
}: {
  initialProofs: AdminDomainProofRow[];
}) {
  const router = useRouter();
  const noteInputRef = useRef<HTMLTextAreaElement>(null);
  const [proofs, setProofs] = useState<AdminDomainProofRow[]>(initialProofs);
  const [statusFilter, setStatusFilter] = useState<"all" | DomainProofStatus>(
    "pending",
  );
  const [domainFilter, setDomainFilter] = useState<"all" | CalibrationDomain>(
    "all",
  );
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialProofs[0]?.id ?? null,
  );
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
  } | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialProofs.map((p) => [p.id, p.reviewerNotes ?? ""])),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [brokenPhotos, setBrokenPhotos] = useState<Record<string, boolean>>({});

  const counts = useMemo(
    () => ({
      all: proofs.length,
      pending: proofs.filter((p) => p.status === "pending").length,
      needs_revision: proofs.filter((p) => p.status === "needs_revision").length,
      approved: proofs.filter((p) => p.status === "approved").length,
      rejected: proofs.filter((p) => p.status === "rejected").length,
    }),
    [proofs],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return proofs.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (domainFilter !== "all" && p.domain !== domainFilter) return false;
      if (!q) return true;
      return (
        p.applicantName.toLowerCase().includes(q) ||
        p.applicantEmail.toLowerCase().includes(q) ||
        p.credentialTitle.toLowerCase().includes(q) ||
        CALIBRATION_EXAMS[p.domain].practiceCode.toLowerCase().includes(q)
      );
    });
  }, [proofs, statusFilter, domainFilter, search]);

  const activeProof =
    visible.find((p) => p.id === selectedId) ?? visible[0] ?? null;
  const activeFile =
    activeProof?.files.find((f) => f.id === selectedFileId) ??
    activeProof?.files[0] ??
    null;

  const decide = useCallback(
    async (
      proofId: string,
      status: "approved" | "needs_revision" | "rejected",
    ) => {
      const reviewerNotes = (notesById[proofId] ?? "").trim();
      if (status !== "approved" && reviewerNotes.length < 5) {
        toast.error(
          "Add brief feedback (at least 5 characters) before requesting revision or rejecting.",
        );
        noteInputRef.current?.focus();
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
    },
    [notesById, router],
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (lightboxImage) {
        if (e.key === "Escape") {
          setLightboxImage(null);
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!activeProof || visible.length === 0) return;

      const idx = visible.findIndex((p) => p.id === activeProof.id);
      const key = e.key.toLowerCase();

      if (key === "j" && idx >= 0 && idx < visible.length - 1) {
        e.preventDefault();
        setSelectedId(visible[idx + 1].id);
        setSelectedFileId(null);
      } else if (key === "k" && idx > 0) {
        e.preventDefault();
        setSelectedId(visible[idx - 1].id);
        setSelectedFileId(null);
      } else if (key === "a" && busyId !== activeProof.id) {
        e.preventDefault();
        void decide(activeProof.id, "approved");
      } else if (key === "r" && busyId !== activeProof.id) {
        e.preventDefault();
        const existingNote = (notesById[activeProof.id] ?? "").trim();
        if (existingNote.length >= 5) {
          void decide(activeProof.id, "needs_revision");
        } else {
          noteInputRef.current?.focus();
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeProof, busyId, decide, lightboxImage, notesById, visible]);

  function applyPreset(proofId: string, presetText: string) {
    setNotesById((prev) => ({ ...prev, [proofId]: presetText }));
    noteInputRef.current?.focus();
  }

  return (
    <div className="grid gap-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Filter proof submissions"
        >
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
              aria-selected={statusFilter === key}
              onClick={() => {
                setStatusFilter(key);
                setSelectedFileId(null);
              }}
              className={`button small ${statusFilter === key ? "" : "secondary"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, credential…"
              aria-label="Search domain proofs"
              className="min-h-[38px] rounded-lg border border-[var(--line-strong)] bg-[var(--paper)] pl-8 pr-3 text-sm text-[var(--ink)]"
            />
          </div>
          <select
            value={domainFilter}
            onChange={(e) =>
              setDomainFilter(e.target.value as "all" | CalibrationDomain)
            }
            aria-label="Filter by domain"
            className="min-h-[38px] rounded-lg border border-[var(--line-strong)] bg-[var(--paper)] px-3 text-sm text-[var(--ink)]"
          >
            <option value="all">All domains</option>
            <option value="medical_clinical">MED-2026 · Medical</option>
            <option value="legal_compliance">LEG-2026 · Legal</option>
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="empty-state">
          <h2>
            No{" "}
            {statusFilter === "all"
              ? ""
              : DOMAIN_PROOF_STATUS_LABELS[statusFilter].toLowerCase() + " "}
            domain proofs
          </h2>
          <p>
            Submissions for Medical &amp; Clinical and Legal &amp; Compliance
            proof review appear here automatically.
          </p>
        </div>
      ) : (
        <div className="proof-workbench">
          {/* Left Queue */}
          <aside className="proof-queue" aria-label="Proof review queue">
            <div className="proof-queue-head">
              <span>{visible.length} submissions</span>
              <span className="proof-kbd-hint">J/K nav · A approve · R revise</span>
            </div>
            <div className="proof-queue-list">
              {visible.map((p) => {
                const selected = activeProof?.id === p.id;
                const code = CALIBRATION_EXAMS[p.domain].practiceCode;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(p.id);
                      setSelectedFileId(null);
                    }}
                    className={`proof-queue-item${selected ? " is-selected" : ""}`}
                    aria-current={selected ? "true" : undefined}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 w-full">
                      <div className="w-9 h-9 rounded-xl overflow-hidden shrink-0 border border-[var(--line-strong)] bg-gradient-to-br from-[#2f7bff] to-[#0a3594] text-white flex items-center justify-center text-xs font-bold">
                        {p.hasPhoto && !brokenPhotos[p.applicantId] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/api/admin/applicants/${p.applicantId}/photo`}
                            alt=""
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
                      <div className="min-w-0 flex-1 text-left">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="truncate text-sm text-[var(--ink)]">
                            {p.applicantName}
                          </strong>
                          <span className="proof-code-tag">{code}</span>
                        </div>
                        <p className="m-0 truncate text-xs text-[var(--ink-secondary)]">
                          {p.credentialTitle}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted">
                          <span>
                            {p.files.length} file{p.files.length === 1 ? "" : "s"} ·{" "}
                            {formatShortManila(p.updatedAt)}
                          </span>
                          <span
                            className={`status-badge text-[11px] px-2 py-0.5 ${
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
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Sticky Inspector */}
          {activeProof ? (
            <article className="proof-inspector">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {activeProof.hasPhoto && !brokenPhotos[activeProof.applicantId] ? (
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxImage({
                          src: `/api/admin/applicants/${activeProof.applicantId}/photo`,
                          alt: `${activeProof.applicantName} profile photo`,
                        })
                      }
                      className="group relative w-14 h-14 rounded-2xl overflow-hidden shrink-0 border border-[var(--line-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                      title="Zoom applicant profile photo"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/admin/applicants/${activeProof.applicantId}/photo`}
                        alt={`${activeProof.applicantName} photo`}
                        className="w-full h-full object-cover"
                        onError={() =>
                          setBrokenPhotos((prev) => ({
                            ...prev,
                            [activeProof.applicantId]: true,
                          }))
                        }
                      />
                      <span
                        className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white"
                        aria-hidden="true"
                      >
                        <ZoomIn size={16} />
                      </span>
                    </button>
                  ) : (
                    <div className="w-14 h-14 rounded-2xl shrink-0 border border-[var(--line-strong)] bg-gradient-to-br from-[#2f7bff] to-[#0a3594] text-white flex items-center justify-center font-bold">
                      {initialsFor(activeProof.applicantName)}
                    </div>
                  )}
                  <VerificationBadge
                    variant="token"
                    kind="domain"
                    id={mapCalibrationDomainToBadgeId(activeProof.domain)}
                    tier={
                      activeProof.status === "approved"
                        ? "verified_specialist"
                        : "locked"
                    }
                    size={48}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="m-0 text-lg font-bold">
                        {activeProof.applicantName}
                      </h2>
                      <span
                        className={`status-badge ${
                          activeProof.status === "approved"
                            ? "shortlisted"
                            : activeProof.status === "pending"
                              ? "attempt-needs_review"
                              : "attempt-failed"
                        }`}
                      >
                        {DOMAIN_PROOF_STATUS_LABELS[activeProof.status]}
                      </span>
                    </div>
                    <p className="text-sm text-muted m-0">
                      {activeProof.applicantEmail} ·{" "}
                      <strong>{CALIBRATION_EXAMS[activeProof.domain].shortTitle}</strong>{" "}
                      · Updated {formatManila(activeProof.updatedAt)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-2 text-sm">
                <div>
                  <span className="text-muted">Claimed credential: </span>
                  <strong>{activeProof.credentialTitle}</strong>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                  <p className="m-0 whitespace-pre-wrap">
                    {activeProof.proofSummary}
                  </p>
                </div>
                {activeProof.supportingUrl ? (
                  <div>
                    <a
                      href={activeProof.supportingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-link inline-flex items-center gap-1.5 break-all"
                    >
                      {activeProof.supportingUrl}{" "}
                      <ExternalLink size={13} aria-hidden="true" />
                    </a>
                  </div>
                ) : null}
              </div>

              {/* Inline File Viewer */}
              {activeProof.files.length > 0 ? (
                <div className="grid gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                      Attached proof files ({activeProof.files.length})
                    </span>
                    {activeFile ? (
                      <a
                        href={`/api/domain-proofs/files/${activeFile.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-link text-xs inline-flex items-center gap-1"
                      >
                        Open original <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeProof.files.map((f, idx) => {
                      const isActive = activeFile?.id === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSelectedFileId(f.id)}
                          className={`proof-file-tab${isActive ? " is-active" : ""}`}
                        >
                          <FileText size={13} aria-hidden="true" />
                          <span className="truncate max-w-[180px]">
                            {idx + 1}. {f.fileName}
                          </span>
                          <span className="text-[11px] opacity-75">
                            {formatBytes(f.sizeBytes)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {activeFile ? (
                    <div className="proof-viewer">
                      {activeFile.mimeType.startsWith("image/") ? (
                        <div className="relative flex flex-col items-center gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/domain-proofs/files/${activeFile.id}`}
                            alt={activeFile.fileName}
                            className="proof-viewer-img"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                src: `/api/domain-proofs/files/${activeFile.id}`,
                                alt: activeFile.fileName,
                              })
                            }
                            className="button small secondary"
                          >
                            <ZoomIn size={14} aria-hidden="true" />
                            Zoom full size
                          </button>
                        </div>
                      ) : activeFile.mimeType === "application/pdf" ? (
                        <PdfBlobPreview
                          fileId={activeFile.id}
                          fileName={activeFile.fileName}
                          fileUrl={`/api/domain-proofs/files/${activeFile.id}`}
                        />
                      ) : (
                        <div className="proof-viewer-empty">
                          <FileText size={22} aria-hidden="true" />
                          <span>{activeFile.fileName}</span>
                          <a
                            href={`/api/domain-proofs/files/${activeFile.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="button small secondary"
                          >
                            Open file <ExternalLink size={13} aria-hidden="true" />
                          </a>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-muted">
                  No uploaded files attached — review the verifiable link and
                  summary above.
                </div>
              )}

              {/* Reviewer Decision Panel */}
              <div className="grid gap-3 pt-3 border-t border-[var(--line)]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-muted mr-1">
                    Quick presets:
                  </span>
                  {FEEDBACK_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="proof-preset-chip"
                      onClick={() => applyPreset(activeProof.id, preset.text)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="field">
                  <label htmlFor={`note-${activeProof.id}`}>
                    Reviewer feedback (required for revision or rejection)
                  </label>
                  <textarea
                    ref={noteInputRef}
                    id={`note-${activeProof.id}`}
                    rows={3}
                    value={notesById[activeProof.id] ?? ""}
                    onChange={(e) =>
                      setNotesById((prev) => ({
                        ...prev,
                        [activeProof.id]: e.target.value,
                      }))
                    }
                    placeholder="Optional note on approval; explain what is needed when requesting revision."
                    maxLength={1000}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busyId === activeProof.id}
                    onClick={() => void decide(activeProof.id, "approved")}
                    className="button small"
                  >
                    {busyId === activeProof.id ? (
                      <LoaderCircle
                        size={14}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2 size={14} aria-hidden="true" />
                    )}
                    Approve &amp; unlock exam
                  </button>
                  <button
                    type="button"
                    disabled={busyId === activeProof.id}
                    onClick={() => void decide(activeProof.id, "needs_revision")}
                    className="button small secondary"
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    Request revision
                  </button>
                  <button
                    type="button"
                    disabled={busyId === activeProof.id}
                    onClick={() => void decide(activeProof.id, "rejected")}
                    className="button small secondary text-[var(--danger)]"
                  >
                    <XCircle size={14} aria-hidden="true" />
                    Reject
                  </button>
                </div>
              </div>
            </article>
          ) : null}
        </div>
      )}

      {/* Zoom Lightbox Modal */}
      {lightboxImage ? (
        <div
          className="proof-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.alt}
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="proof-lightbox-inner"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="proof-lightbox-close"
              onClick={() => setLightboxImage(null)}
              aria-label="Close image preview"
            >
              <X size={18} aria-hidden="true" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxImage.src}
              alt={lightboxImage.alt}
              className="proof-lightbox-img"
            />
            <p className="proof-lightbox-caption">{lightboxImage.alt}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
