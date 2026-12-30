"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, LoaderCircle, X } from "lucide-react";
import { toast } from "sonner";
import { trackCareersEvent } from "@/lib/analytics-client";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import type { MaterialCondition } from "@/lib/role-metadata";
import {
  ApplicationReceipt,
  type ApplicationReceiptData,
} from "./application-receipt";

export function ApplicationReviewModal({
  open,
  onClose,
  jobId,
  title,
  opportunityLabel,
  paySummary,
  resumeName,
  materialConditions = [],
  onSubmitted,
}: {
  open: boolean;
  onClose: () => void;
  jobId: string;
  title: string;
  opportunityLabel?: string;
  paySummary?: string | null;
  resumeName: string;
  materialConditions?: MaterialCondition[];
  onSubmitted: (receipt: ApplicationReceiptData) => void;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<ApplicationReceiptData | null>(null);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  const dialogRef = useDialogA11y(open, onClose, { disabled: busy });

  useEffect(() => {
    if (!open) return;
    trackCareersEvent({
      eventName: "application_start",
      flowType: "standard",
      jobId,
    });
  }, [open, jobId]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, coverNote: note }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        const existing: ApplicationReceiptData = data.application ?? {
          id: "",
          submittedAt: new Date().toISOString(),
          resumeName: resumeName || null,
          status: "submitted",
        };
        setAlreadySubmitted(true);
        setReceipt(existing);
        onSubmitted(existing);
        toast.info("You have already applied for this role.");
        router.refresh();
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || "Could not submit your application.");
      }
      const created: ApplicationReceiptData = {
        id: String(data.id),
        submittedAt: String(data.submittedAt || new Date().toISOString()),
        resumeName:
          data.resumeName !== undefined ? data.resumeName : resumeName || null,
        status: String(data.status || "submitted"),
      };
      trackCareersEvent({
        eventName: "application_submit",
        flowType: "standard",
        jobId,
      });
      setReceipt(created);
      onSubmitted(created);
      toast.success("Application submitted.");
      router.refresh();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not submit your application. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="email-modal review-app-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-modal-title"
        tabIndex={-1}
      >
        <div className="email-modal-header">
          <div>
            {opportunityLabel ? (
              <span className="eyebrow">{opportunityLabel}</span>
            ) : null}
            <h2 id="review-modal-title">
              {receipt ? "Application receipt" : "Review application"}
            </h2>
          </div>
          <button
            type="button"
            className="email-modal-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Close review dialog"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {receipt ? (
          <>
            <ApplicationReceipt
              title={title}
              receipt={receipt}
              alreadySubmitted={alreadySubmitted}
              compact
            />
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                className="button secondary"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="form-stack">
            <div className="email-meta-bar">
              <div>
                <strong>Role:</strong> {title}
              </div>
              {paySummary ? (
                <div>
                  <strong>Pay &amp; terms:</strong> {paySummary}
                </div>
              ) : null}
            </div>

            {materialConditions.length > 0 && (
              <div className="review-conditions">
                <strong>Key conditions</strong>
                <ul>
                  {materialConditions.slice(0, 4).map((c) => (
                    <li key={`${c.kind}-${c.label}`}>
                      <strong>{c.label}:</strong> {c.detail}
                    </li>
                  ))}
                </ul>
                <Link
                  href={`/careers/jobs/${jobId}`}
                  className="text-link text-sm"
                  onClick={onClose}
                >
                  Read full role details
                </Link>
              </div>
            )}

            <div className="saved-resume">
              <FileText size={20} aria-hidden="true" />
              <span>{resumeName || "Your saved résumé"}</span>
              <Link href="/careers/profile">Change</Link>
            </div>

            <div className="field">
              <label htmlFor={`review-note-${jobId}`}>
                Note to recruitment <span>Optional</span>
              </label>
              <textarea
                id={`review-note-${jobId}`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={3000}
                rows={4}
                disabled={busy}
                placeholder="Highlight relevant experience, language fluency, or availability."
              />
              <p className="field-help text-right">{note.length} / 3,000</p>
            </div>

            {error ? (
              <p className="field-error" role="alert">
                {error}
              </p>
            ) : null}

            <p className="text-xs text-muted">
              Your profile and saved résumé will be shared with the ACES hiring
              team for this role. Review our{" "}
              <Link href="/privacy" className="underline">
                applicant privacy notice
              </Link>{" "}
              and{" "}
              <a
                href="https://acesintelligence.xyz/legal"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                full terms
              </a>
              .
            </p>

            <div className="review-modal-actions">
              <button
                type="button"
                className="button secondary"
                onClick={onClose}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="button"
                disabled={busy}
                aria-label={`Submit application for ${title}`}
              >
                {busy ? (
                  <>
                    <LoaderCircle
                      size={17}
                      className="animate-spin"
                      aria-hidden="true"
                    />{" "}
                    Submitting…
                  </>
                ) : (
                  "Submit application"
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
