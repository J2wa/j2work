"use client";
import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  LoaderCircle,
  Mail,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { applicationStatuses, statusLabels } from "@/lib/validation";
import {
  defaultApplicantEmailDraft,
  normalizeApplicantEmailBody,
} from "@/lib/email-template";
import { ReviewOnboardButton } from "./review-onboard-modal";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

export function ApplicationActions({
  id,
  applicantName,
  applicantEmail,
  jobTitle,
  status,
  delivery,
  emailError,
  careersFromEmail,
  aiDraftAvailable,
  unifiedRecruitmentEnabled = false,
  hideInlineOnboard = false,
  applicantId,
  onboardingStatus,
  onboardingProjectName,
  layout = "inline",
  emailHistorySlot,
  onDeleted,
}: {
  id: string;
  applicantName: string;
  applicantEmail: string;
  jobTitle: string;
  status: (typeof applicationStatuses)[number];
  delivery: string | null;
  emailError: string | null;
  careersFromEmail: string | null;
  aiDraftAvailable: boolean;
  unifiedRecruitmentEnabled?: boolean;
  hideInlineOnboard?: boolean;
  applicantId?: string;
  onboardingStatus?: string | null;
  onboardingProjectName?: string | null;
  layout?: "inline" | "separated";
  emailHistorySlot?: ReactNode;
  onDeleted?: () => void;
}) {
  const [value, setValue] = useState(status);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Applicant email composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [emailStatus, setEmailStatus] = useState(status);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [aiNotes, setAiNotes] = useState("");
  const [draftingAi, setDraftingAi] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const emailDialogRef = useDialogA11y(composerOpen, () => setComposerOpen(false), {
    disabled: sendingEmail,
  });
  const [composerError, setComposerError] = useState("");
  const sendRequest = useRef<{ details: string; id: string } | null>(null);

  const router = useRouter();

  function openComposer() {
    applyStatusTemplate(value);
    setAiNotes("");
    setComposerOpen(true);
  }

  function applyStatusTemplate(
    templateStatus: (typeof applicationStatuses)[number],
  ) {
    const preset = defaultApplicantEmailDraft({
      name: applicantName,
      title: jobTitle,
      status: templateStatus,
    });
    setSubject(preset.subject);
    setBody(preset.body);
    setEmailStatus(templateStatus);
    setComposerError("");
  }

  async function update(email = false) {
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/applications/${id}${email ? "/email" : ""}`,
        {
          method: email ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(email ? {} : { status: value }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");
      toast.success(
        email
          ? "Notification retry queued. Refresh to see its delivery status."
          : "Application status updated.",
      );
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function removeApplication() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/applications/${id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not delete application.");
      toast.success("Application deleted.");
      setConfirmDelete(false);
      onDeleted?.();
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not delete application.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function generateAiDraft() {
    if (aiNotes.trim().length < 3) {
      setComposerError("Add a brief instruction for Gemini first.");
      return;
    }
    setDraftingAi(true);
    setComposerError("");
    try {
      const res = await fetch(
        `/api/admin/applications/${id}/applicant-email/draft`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes: aiNotes.trim(), status: emailStatus }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not draft email with Gemini.");
      }
      setSubject(data.draft.subject);
      setBody(data.draft.body);
      toast.success("Email draft updated with Gemini.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not draft email.";
      setComposerError(message);
      toast.error(message);
    } finally {
      setDraftingAi(false);
    }
  }

  async function sendToApplicant(e: React.FormEvent) {
    e.preventDefault();
    setComposerError("");
    if (subject.trim().length < 3) {
      setComposerError("Enter an email subject.");
      return;
    }
    if (body.trim().length < 10) {
      setComposerError("Write a brief message to the applicant.");
      return;
    }
    setSendingEmail(true);
    try {
      const details = { subject: subject.trim(), body: body.trim(), status: emailStatus };
      const fingerprint = JSON.stringify(details);
      if (sendRequest.current?.details !== fingerprint) {
        sendRequest.current = { details: fingerprint, id: crypto.randomUUID() };
      }
      const res = await fetch(
        `/api/admin/applications/${id}/applicant-email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...details,
            requestId: sendRequest.current.id,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not send email to applicant.");
      }
      toast.success(`Email sent to ${applicantEmail} from ${data.from}.`);
      sendRequest.current = null;
      setComposerOpen(false);
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not send email.";
      setComposerError(message);
      toast.error(message);
    } finally {
      setSendingEmail(false);
    }
  }

  const deleteControl = confirmDelete ? (
    <div className="delete-confirm-row" role="alert">
      <span>Delete permanently?</span>
      <div>
        <button
          type="button"
          className="button small danger"
          disabled={busy}
          onClick={removeApplication}
        >
          {busy ? "Deleting…" : "Confirm"}
        </button>
        <button
          type="button"
          className="button small secondary"
          disabled={busy}
          onClick={() => setConfirmDelete(false)}
        >
          Cancel
        </button>
      </div>
    </div>
  ) : (
    <button
      type="button"
      className="button small danger-outline"
      disabled={busy}
      onClick={() => setConfirmDelete(true)}
    >
      <Trash2 size={14} aria-hidden="true" /> Delete
    </button>
  );

  const notificationControl = (
    <>
      <small>
        Internal recruitment notification · {delivery || "Not queued"}
      </small>
      {emailError && (
        <small>
          {emailError === "not_configured"
            ? "Email configuration required."
            : emailError === "retry_window_expired"
              ? "Check Resend delivery logs before any further send."
              : "Delivery failed. Check email configuration and retry."}
        </small>
      )}
      {delivery && ["pending", "failed", "sending"].includes(delivery) && (
        <button
          className="text-link"
          disabled={busy}
          onClick={() => update(true)}
        >
          Retry notification
        </button>
      )}
    </>
  );

  return (
    <div className={layout === "separated" ? "space-y-4" : "application-actions"}>
      {layout === "separated" ? (
        <>
          <section className="review-drawer-section" aria-label="Review and status">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3>1. Review &amp; status</h3>
              <span className={`status-badge ${status}`}>{statusLabels[status]}</span>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="field grow" htmlFor={`status-${id}`}>
                Application status
                <select
                  id={`status-${id}`}
                  value={value}
                  disabled={busy}
                  onChange={(e) => setValue(e.target.value as typeof status)}
                >
                  {applicationStatuses.map((s) => (
                    <option key={s} value={s}>
                      {statusLabels[s]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="button small"
                disabled={busy || value === status}
                onClick={() => update()}
              >
                {busy ? "Working…" : "Save status"}
              </button>
            </div>
            <div className="mt-4 pt-3 border-t flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted">
                Removing an application deletes it permanently.
              </span>
              {deleteControl}
            </div>
          </section>

          <section className="review-drawer-section" aria-label="Applicant messaging">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3>2. Applicant messaging</h3>
              <span className="text-xs text-muted">Sends via careers email</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="button small secondary"
                disabled={busy}
                onClick={openComposer}
              >
                <Mail size={14} aria-hidden="true" /> Draft email to applicant
              </button>
            </div>
            <div className="mt-3 grid gap-1">{notificationControl}</div>
            {emailHistorySlot}
          </section>
        </>
      ) : (
        <>
          <span className={`status-badge ${status}`}>{statusLabels[status]}</span>
          <label className="sr-only" htmlFor={`status-${id}`}>
            Application status
          </label>
          <select
            id={`status-${id}`}
            value={value}
            disabled={busy}
            onChange={(e) => setValue(e.target.value as typeof status)}
          >
            {applicationStatuses.map((s) => (
              <option key={s} value={s}>
                {statusLabels[s]}
              </option>
            ))}
          </select>
          <button
            className="button small"
            disabled={busy || value === status}
            onClick={() => update()}
          >
            {busy ? "Working…" : "Save status"}
          </button>

          <button
            type="button"
            className="button small secondary"
            disabled={busy}
            onClick={openComposer}
          >
            <Mail size={14} aria-hidden="true" /> Draft email
          </button>

          {unifiedRecruitmentEnabled &&
            !hideInlineOnboard &&
            applicantId &&
            (status === "shortlisted" || Boolean(onboardingStatus)) && (
              <ReviewOnboardButton
                canStart={status === "shortlisted"}
                applicantId={applicantId}
                applicantName={applicantName}
                applicationId={id}
                onboardingStatus={onboardingStatus}
                onboardingProjectName={onboardingProjectName}
                onDone={() => router.refresh()}
              />
            )}

          {deleteControl}
          {notificationControl}
        </>
      )}

      {composerOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !sendingEmail) {
              setComposerOpen(false);
            }
          }}
        >
          <div
            ref={emailDialogRef}
            tabIndex={-1}
            className="email-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`email-modal-title-${id}`}
          >
            <div className="email-modal-header">
              <div>
                <span className="eyebrow">Applicant Email</span>
                <h2 id={`email-modal-title-${id}`}>
                  Draft email to {applicantName}
                </h2>
              </div>
              <button
                type="button"
                className="email-modal-close"
                aria-label="Close email composer"
                disabled={sendingEmail}
                onClick={() => setComposerOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="email-meta-bar">
              <div>
                <strong>From:</strong>{" "}
                <span>
                  {careersFromEmail ||
                    "Not configured (set RESEND_API_KEY and RESEND_FROM_EMAIL)"}
                </span>
              </div>
              <div>
                <strong>To:</strong>{" "}
                <span>
                  {applicantName} &lt;{applicantEmail}&gt;
                </span>
              </div>
              <div>
                <strong>Role:</strong> <span>{jobTitle}</span>
              </div>
            </div>

            <div className="email-preset-row">
              <span className="email-preset-label">Template:</span>
              {applicationStatuses.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="email-preset-btn"
                  aria-pressed={emailStatus === s}
                  disabled={sendingEmail || draftingAi}
                  onClick={() => applyStatusTemplate(s)}
                >
                  {statusLabels[s]}
                </button>
              ))}
            </div>

            <div className="email-ai-box">
              <label htmlFor={`ai-email-notes-${id}`}>
                <Sparkles size={14} aria-hidden="true" /> Draft with Gemini{" "}
                <span>Optional</span>
              </label>
              <div className="email-ai-row">
                <input
                  id={`ai-email-notes-${id}`}
                  type="text"
                  maxLength={1500}
                  value={aiNotes}
                  disabled={draftingAi || sendingEmail || !aiDraftAvailable}
                  placeholder={
                    aiDraftAvailable
                      ? "e.g. Shortlisted — invite to a 20-min screening call this Thursday afternoon PHT"
                      : "Set GEMINI_API_KEY on the server to enable AI email drafting"
                  }
                  onChange={(e) => setAiNotes(e.target.value)}
                />
                <button
                  type="button"
                  className="button small secondary"
                  disabled={
                    draftingAi ||
                    sendingEmail ||
                    !aiDraftAvailable ||
                    aiNotes.trim().length < 3
                  }
                  onClick={generateAiDraft}
                >
                  {draftingAi ? (
                    <>
                      <LoaderCircle size={14} className="animate-spin" />{" "}
                      Drafting…
                    </>
                  ) : (
                    "Generate draft"
                  )}
                </button>
              </div>
            </div>

            <form className="form-stack" onSubmit={sendToApplicant} noValidate>
              <div className="field">
                <label htmlFor={`applicant-subject-${id}`}>Subject</label>
                <input
                  id={`applicant-subject-${id}`}
                  type="text"
                  required
                  maxLength={200}
                  value={subject}
                  disabled={sendingEmail || draftingAi}
                  onChange={(e) => setSubject(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor={`applicant-body-${id}`}>Message</label>
                <textarea
                  id={`applicant-body-${id}`}
                  rows={8}
                  required
                  maxLength={6000}
                  value={body}
                  disabled={sendingEmail || draftingAi}
                  onChange={(e) => setBody(e.target.value)}
                />
              </div>

              <details className="email-preview">
                <summary>Preview message</summary>
                <p><strong>{subject}</strong></p>
                <div>{normalizeApplicantEmailBody(body)}</div>
              </details>

              {composerError ? (
                <div className="error-box" role="alert">
                  {composerError}
                </div>
              ) : null}

              <div className="email-modal-actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={sendingEmail}
                  onClick={() => setComposerOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button"
                  disabled={sendingEmail || draftingAi || !careersFromEmail}
                >
                  {sendingEmail ? (
                    <>
                      <LoaderCircle size={16} className="animate-spin" />{" "}
                      Sending…
                    </>
                  ) : (
                    <>
                      <Send size={15} aria-hidden="true" /> Send from careers
                      email
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
