"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  LoaderCircle,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  CALIBRATION_EXAMS,
  CREDENTIAL_SUGGESTIONS,
  type CalibrationDomain,
} from "@/lib/calibration-catalog";
import {
  DOMAIN_PROOF_STATUS_LABELS,
  MAX_PROOF_FILES_PER_DOMAIN,
  MAX_PROOF_FILE_BYTES,
  type ApplicantDomainProofDTO,
} from "@/lib/assessment-gates";

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DomainProofPanel({
  domain,
  initialProof,
  onUpdated,
}: {
  domain: CalibrationDomain;
  initialProof: ApplicantDomainProofDTO | null;
  onUpdated?: (proof: ApplicantDomainProofDTO) => void;
}) {
  const router = useRouter();
  const exam = CALIBRATION_EXAMS[domain];
  const [proof, setProof] = useState<ApplicantDomainProofDTO | null>(
    initialProof,
  );
  const [credentialTitle, setCredentialTitle] = useState(
    initialProof?.credentialTitle ?? "",
  );
  const [proofSummary, setProofSummary] = useState(
    initialProof?.proofSummary ?? "",
  );
  const [supportingUrl, setSupportingUrl] = useState(
    initialProof?.supportingUrl ?? "",
  );
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const existingFiles = proof?.files ?? [];
  const remainingSlots = Math.max(
    0,
    MAX_PROOF_FILES_PER_DOMAIN - existingFiles.length,
  );
  const isApproved = proof?.status === "approved";

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    setError("");
    const incoming = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!incoming.length) return;

    if (incoming.length + selectedFiles.length > remainingSlots) {
      setError(
        `You can attach up to ${MAX_PROOF_FILES_PER_DOMAIN} proof files total (${remainingSlots} slot${remainingSlots === 1 ? "" : "s"} remaining).`,
      );
      return;
    }

    for (const f of incoming) {
      if (f.size > MAX_PROOF_FILE_BYTES) {
        setError(`"${f.name}" exceeds the 4 MB limit.`);
        return;
      }
      if (
        ![
          "application/pdf",
          "image/jpeg",
          "image/png",
          "image/webp",
        ].includes(f.type)
      ) {
        setError("Attach only PDF, JPG, PNG, or WebP files.");
        return;
      }
    }

    setSelectedFiles((prev) => [...prev, ...incoming]);
  }

  async function handleRemoveExisting(fileId: string) {
    setRemovingId(fileId);
    setError("");
    try {
      const res = await fetch(`/api/domain-proofs/files/${fileId}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not remove file.");
      if (proof) {
        const nextProof = {
          ...proof,
          files: proof.files.filter((f) => f.id !== fileId),
        };
        setProof(nextProof);
        onUpdated?.(nextProof);
      }
      toast.success("Proof file removed.");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not remove file.";
      setError(msg);
      toast.error(msg);
    } finally {
      setRemovingId(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (credentialTitle.trim().length < 3) {
      setError("Enter your claimed credential, license, or professional role.");
      return;
    }
    if (proofSummary.trim().length < 20) {
      setError(
        "Briefly explain how your proof supports your domain claim (at least 20 characters).",
      );
      return;
    }
    if (
      existingFiles.length === 0 &&
      selectedFiles.length === 0 &&
      !supportingUrl.trim()
    ) {
      setError(
        "Upload at least one proof file (PDF/image) or provide a verifiable https:// link.",
      );
      return;
    }

    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("domain", domain);
      fd.append("credentialTitle", credentialTitle.trim());
      fd.append("proofSummary", proofSummary.trim());
      fd.append("supportingUrl", supportingUrl.trim());
      for (const file of selectedFiles) {
        fd.append("files", file);
      }

      const res = await fetch("/api/domain-proofs", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not submit domain proof.");
      }

      setProof(data.proof);
      setSelectedFiles([]);
      onUpdated?.(data.proof);
      toast.success(
        "Domain proof submitted for manual admin review.",
      );
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not submit domain proof.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="panel grid gap-4"
      aria-labelledby={`proof-heading-${domain}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="eyebrow">Step 2 · Domain Expert Proof Required</span>
          <h2 id={`proof-heading-${domain}`} className="mt-0.5">
            Verify your {exam.shortTitle} expertise
          </h2>
          <p className="text-sm text-muted mt-1 max-w-[68ch]">
            Submit any supporting evidence showing your background in{" "}
            <strong>{exam.title}</strong> — license/PRC/Bar ID, diploma,
            transcript, hospital or firm badge, COE, publications, or a
            verifiable public link. An ACES admin reviews every submission
            manually before unlocking this exam.
          </p>
        </div>
        <span
          className={`status-badge ${
            proof?.status === "approved"
              ? "shortlisted"
              : proof?.status === "pending"
                ? "attempt-needs_review"
                : proof?.status === "needs_revision" ||
                    proof?.status === "rejected"
                  ? "attempt-failed"
                  : "attempt-submitted"
          }`}
        >
          {proof ? DOMAIN_PROOF_STATUS_LABELS[proof.status] : "Not submitted"}
        </span>
      </div>

      {proof?.status === "pending" ? (
        <div
          className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3.5 text-sm text-[var(--ink)] flex items-start gap-2.5"
          role="status"
        >
          <Clock size={17} className="shrink-0 mt-0.5 text-[var(--warning)]" aria-hidden="true" />
          <div>
            <strong>Awaiting manual admin review.</strong> Our specialist
            operations team is checking your submitted evidence. You can still
            update details or attach additional files below while pending.
          </div>
        </div>
      ) : null}

      {proof?.status === "needs_revision" || proof?.status === "rejected" ? (
        <div
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-3.5 text-sm text-[var(--ink)] flex items-start gap-2.5"
          role="alert"
        >
          <ShieldAlert size={17} className="shrink-0 mt-0.5 text-[var(--danger)]" aria-hidden="true" />
          <div>
            <strong>
              {proof.status === "needs_revision"
                ? "Revision requested:"
                : "Submission not approved:"}
            </strong>{" "}
            {proof.reviewerNotes ||
              "Please submit clearer or stronger supporting evidence."}
          </div>
        </div>
      ) : null}

      {isApproved ? (
        <div
          className="rounded-xl border border-[var(--success-border)] bg-[var(--success-bg)] p-3.5 text-sm text-[var(--ink)] flex items-start gap-2.5"
          role="status"
        >
          <CheckCircle2 size={17} className="shrink-0 mt-0.5 text-[var(--success)]" aria-hidden="true" />
          <div>
            <strong>Proof approved.</strong> Your {exam.shortTitle} domain exam
            is unlocked below.
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="form-stack">
          <div className="field">
            <label htmlFor={`credential-title-${domain}`}>
              Claimed credential, license, or role title
            </label>
            <input
              id={`credential-title-${domain}`}
              list={`credential-list-${domain}`}
              value={credentialTitle}
              onChange={(e) => setCredentialTitle(e.target.value)}
              placeholder="e.g., PRC MD, PRC RN, Bar-Admitted Attorney, Clinical Pharmacist"
              maxLength={120}
              required
            />
            <datalist id={`credential-list-${domain}`}>
              {CREDENTIAL_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div className="field">
            <label htmlFor={`proof-summary-${domain}`}>
              How does your proof support your claim?
            </label>
            <textarea
              id={`proof-summary-${domain}`}
              rows={3}
              value={proofSummary}
              onChange={(e) => setProofSummary(e.target.value)}
              placeholder="Briefly describe your degree, license/registration, years of practice, institution, or what the attached documents show."
              maxLength={1500}
              required
            />
          </div>

          <div className="field">
            <label htmlFor={`supporting-url-${domain}`}>
              Verifiable public link (optional if uploading files)
            </label>
            <input
              id={`supporting-url-${domain}`}
              type="url"
              value={supportingUrl}
              onChange={(e) => setSupportingUrl(e.target.value)}
              placeholder="https://www.linkedin.com/in/… or PRC verification / Scholar link"
              maxLength={500}
            />
          </div>

          <div className="field">
            <label htmlFor={`proof-files-${domain}`}>
              Supporting files (PDF, JPG, PNG, WebP · up to{" "}
              {MAX_PROOF_FILES_PER_DOMAIN} files, 4 MB each)
            </label>
            <p className="field-help mt-0 mb-2">
              Stored AES-256-GCM encrypted in ACES private storage and viewable
              only by you and authorized ACES reviewers. You may redact sensitive
              government ID numbers while keeping your name and credential clear.
            </p>
            {existingFiles.length > 0 ? (
              <ul className="grid gap-2 list-none p-0 m-0 mb-3">
                {existingFiles.map((f) => (
                  <li
                    key={f.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileText size={16} className="text-[var(--primary-ink)] shrink-0" aria-hidden="true" />
                      <span className="truncate font-medium">{f.fileName}</span>
                      <span className="text-xs text-muted shrink-0">
                        {formatBytes(f.sizeBytes)}
                      </span>
                    </span>
                    <span className="flex items-center gap-3 shrink-0">
                      <a
                        href={`/api/domain-proofs/files/${f.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-link text-xs inline-flex items-center gap-1"
                      >
                        View <ExternalLink size={12} aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        disabled={removingId === f.id}
                        onClick={() => handleRemoveExisting(f.id)}
                        className="text-xs font-semibold text-[var(--danger)] hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 size={12} aria-hidden="true" />
                        {removingId === f.id ? "Removing…" : "Remove"}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}

            {selectedFiles.length > 0 ? (
              <ul className="grid gap-1.5 list-none p-0 m-0 mb-3">
                {selectedFiles.map((f, idx) => (
                  <li
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--primary-border)] bg-[var(--primary-soft)] px-3 py-1.5 text-sm text-[var(--ink)]"
                  >
                    <span className="truncate">
                      Ready: <strong>{f.name}</strong> ({formatBytes(f.size)})
                    </span>
                    <button
                      type="button"
                      className="text-xs font-semibold text-muted hover:text-ink"
                      onClick={() =>
                        setSelectedFiles((prev) =>
                          prev.filter((_, i) => i !== idx),
                        )
                      }
                    >
                      Clear
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {remainingSlots > 0 ? (
              <input
                id={`proof-files-${domain}`}
                type="file"
                multiple
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={handleFilePick}
                disabled={busy}
              />
            ) : (
              <p className="field-help m-0">
                Maximum of {MAX_PROOF_FILES_PER_DOMAIN} files attached. Remove a
                file to upload a replacement.
              </p>
            )}
          </div>

          {error ? (
            <p role="alert" className="field-error m-0">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="button" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                  Submitting proof…
                </>
              ) : (
                <>
                  <Upload size={16} aria-hidden="true" />
                  {proof ? "Update & resubmit proof" : "Submit proof for review"}
                </>
              )}
            </button>
            <small className="text-muted">
              Once an admin approves your proof, the {exam.shortTitle} exam
              unlocks automatically.
            </small>
          </div>
        </form>
      )}
    </section>
  );
}
