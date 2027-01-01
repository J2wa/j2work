"use client";

import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, ShieldCheck, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import {
  summarizeBatchOnboardingOutcome,
  type BatchOnboardingOutcome,
} from "@/lib/admin-helpers";
import {
  OnboardingEmailPreviewPanel,
  type OnboardingPreviewCandidate,
} from "./onboarding-email-preview";

type WorkzoneProject = {
  id: string;
  name: string;
  category: string | null;
  status: string;
};

type PreviewItem = OnboardingPreviewCandidate & {
  portalApplication?: boolean;
  existingWorkzoneUserId: string | null;
};

type PreviewResponse = {
  previewHash: string;
  canIssueInvitation: boolean;
  deliveryChannel?: string;
  adminNote?: string | null;
  targetProjectId: string | null;
  targetProjectName: string | null;
  targetProjectRole: string;
  eligibleCount: number;
  blockedCount: number;
  skippedCount?: number;
  items: PreviewItem[];
};

const ONBOARDING_LABELS: Record<string, string> = {
  shortlisted: "Shortlisted",
  onboarding_invited: "Onboarding invited",
  email_verified: "Email verified",
  contract_pending: "Contract pending",
  ready_for_activation: "Ready for activation",
  active_assigned: "Active / Assigned",
  expired: "Expired",
  failed: "Failed",
  withdrawn: "Withdrawn",
  cancelled: "Cancelled",
};

const RESOLUTION_LABELS: Record<string, string> = {
  new_pending_account: "New pending account",
  existing_verified_link: "Existing employee",
  conflict_ambiguous: "Blocked: ambiguous match",
  blocked: "Blocked",
};

const BLOCKER_LABELS: Record<string, string> = {
  account_banned: "Account banned",
  consent_withdrawn: "Consent withdrawn",
  consent_missing_or_legacy: "Waiting for applicant approval",
  ambiguous_identity: "Ambiguous identity — admin resolution required",
  not_shortlisted: "Application not shortlisted",
  duplicate_active_onboarding: "Onboarding already in progress",
  pending_identity_link_approval: "Identity link approval pending",
  linked_account_unavailable: "Linked account unavailable",
  reserved_or_admin_email_conflict: "Reserved or admin email conflict",
  existing_email_unlinked_requires_binding:
    "Existing employee email — review and bind account first",
  careers_record_unavailable: "Careers record unavailable",
  select_additional_project: "Select a target project",
  already_assigned_to_project: "Already assigned to this project",
  application_already_activated: "Application already activated",
};

function formatOnboardingBlocker(code: string) {
  return BLOCKER_LABELS[code] || code.replaceAll("_", " ");
}

function ConsentHelp({ items, busy, refresh }: {
  items: PreviewItem[];
  busy: boolean;
  refresh: () => Promise<void>;
}) {
  const missing = items.some(item => item.blockers.includes("consent_missing_or_legacy"));
  const withdrawn = items.some(item => item.blockers.includes("consent_withdrawn"));
  if (!missing && !withdrawn) return null;
  const link = "https://careers.acesintelligence.xyz/login?next=%2Fcareers%2Fapplications";
  return (
    <div className="space-y-2 rounded border p-3 text-sm">
      {missing && (
        <>
          <p>Applicants awaiting approval can sign in to Careers, open My applications and choose
            <strong> Approve onboarding</strong> under the shortlisted role. This leaves future job emails unchanged.</p>
          <input className="w-full min-w-0" aria-label="Applicant sign-in link" readOnly value={link}
            onFocus={event => event.target.select()} />
          <button type="button" className="button small secondary" onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              toast.success("Applicant link copied. No email sent.");
            } catch {
              toast.error("Select and copy the link above.");
            }
          }}>Copy applicant link</button>
        </>
      )}
      {withdrawn && <p>Withdrawn consent blocks onboarding. Only the applicant can change their decision.</p>}
      <button type="button" disabled={busy} className="button small secondary" onClick={() => void refresh()}>
        Recheck eligibility
      </button>
    </div>
  );
}

export function ReviewOnboardButton({
  applicantId,
  applicantName,
  canStart,
  applicationId,
  onboardingStatus,
  onboardingProjectName,
  workzoneStatus,
  onDone,
}: {
  applicantId: string;
  applicantName: string;
  canStart: boolean;
  applicationId: string;
  onboardingStatus?: string | null;
  onboardingProjectName?: string | null;
  workzoneStatus?: string | null;
  onDone?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<WorkzoneProject[]>([]);
  const [projectsError, setProjectsError] = useState("");
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [targetProjectId, setTargetProjectId] = useState("");
  const [targetProjectRole, setTargetProjectRole] = useState<
    "Contributor" | "Lead" | "QA" | "Manager"
  >("Contributor");
  const [adminNote, setAdminNote] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useDialogA11y(open, () => setOpen(false), { disabled: busy });

  async function openModal() {
    setPreview(null);
    setAdminNote("");
    setError("");
    setProjectsError("");
    setLoadingProjects(true);
    setOpen(true);
    try {
      const res = await fetch("/api/admin/recruitment/workzone-projects", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load Workzone projects.");
      setProjects(Array.isArray(data.projects) ? data.projects : []);
    } catch (err) {
      setProjectsError(
        err instanceof Error ? err.message : "Could not load Workzone projects.",
      );
    } finally {
      setLoadingProjects(false);
    }
  }

  async function runPreview() {
    setBusy(true);
    setError("");
    setPreview(null);
    try {
      const res = await fetch("/api/admin/recruitment/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          applicantIds: [applicantId],
          targetProjectId: targetProjectId || null,
          targetProjectRole,
          applicationMap: { [applicantId]: applicationId },
          ...(adminNote.trim() ? { adminNote: adminNote.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not preview onboarding.");
      setPreview(data as PreviewResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmSend() {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/recruitment/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          applicantIds: [applicantId],
          targetProjectId: preview.targetProjectId,
          targetProjectRole: preview.targetProjectRole,
          previewHash: preview.previewHash,
          confirmed: true,
          applicationMap: { [applicantId]: applicationId },
          ...(adminNote.trim() ? { adminNote: adminNote.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start onboarding.");
      const result = data.results?.[0];
      if (result?.status === "assigned_existing_employee") {
        toast.success(
          `Direct assignment confirmed for ${applicantName}. Confirmation email status: ${result.mailState || "sent"}.`,
        );
        setOpen(false);
        setPreview(null);
        onDone?.();
        return;
      }
      if (result?.status === "agreement_requested") {
        toast.success(
          `Agreement notice sent to ${applicantName}. Project access stays locked until the required agreement is signed.`,
        );
        setOpen(false);
        setPreview(null);
        onDone?.();
        return;
      }
      if (result?.status === "employee_review") {
        toast.success(
          "Employee review saved. Current access is unchanged. Complete any remaining requirements in Workzone.",
        );
        setOpen(false);
        setPreview(null);
        onDone?.();
        return;
      }
      if (result?.mailState !== "sent" && result?.mailState !== "mock_sent") {
        setPreview(null);
        onDone?.();
        throw new Error(
          `Email delivery failed (${result?.mailError || result?.mailState || "unconfirmed"}). Check the Workzone pipeline before retrying.`,
        );
      }
      toast.success(
        `Onboarding invitation sent to ${applicantName} (${result.mailState}). Project access stays blocked until all gates pass.`,
      );
      setOpen(false);
      setPreview(null);
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm onboarding.");
    } finally {
      setBusy(false);
    }
  }

  const activeOnboarding =
    onboardingStatus &&
    !["expired", "failed", "withdrawn", "cancelled", "active_assigned"].includes(onboardingStatus);
  const blockedByExistingDetection =
    Boolean(workzoneStatus) && workzoneStatus !== "no_existing_account";
  const firstPreviewItem = preview?.items[0];
  const confirmLabel = firstPreviewItem?.reuseVerified
    ? firstPreviewItem.directAssignmentEligible
      ? "Confirm Assignment & Send Confirmation"
      : "Request Agreement & Send Notice"
    : preview?.canIssueInvitation
      ? "Confirm & Send Onboarding Link"
      : "Preview only · Invitations paused";

  return (
    <>
      {onboardingStatus && (
        <small>
          Workzone onboarding: <strong>{ONBOARDING_LABELS[onboardingStatus] || onboardingStatus}</strong>
          {onboardingProjectName ? ` · ${onboardingProjectName}` : ""}
        </small>
      )}
      {canStart && !activeOnboarding && !blockedByExistingDetection && (
        <button
          type="button"
          className="button small"
          onClick={() => void openModal()}
        >
          <UserPlus size={14} aria-hidden="true" />{" "}
          {onboardingStatus === "active_assigned" ? "Review additional project" : "Review & Onboard"}
        </button>
      )}

      {open && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setOpen(false);
          }}
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            className="email-modal wz-preview-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`onboard-title-${applicationId}`}
          >
            <div className="email-modal-header">
              <div>
                <h2 id={`onboard-title-${applicationId}`}>Review &amp; Onboard</h2>
                <p className="text-sm text-muted">
                  {applicantName} · Review identity, gates, and rendered email before sending
                </p>
              </div>
              <button
                type="button"
                className="button small secondary"
                disabled={busy}
                aria-label="Close onboarding modal"
                onClick={() => setOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              {projectsError && (
                <p role="alert" className="error-box">
                  {projectsError}
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field">
                  Target Workzone project (optional)
                  <select
                    value={targetProjectId}
                    disabled={busy || loadingProjects}
                    onChange={(e) => {
                      setTargetProjectId(e.target.value);
                      setPreview(null);
                    }}
                  >
                    <option value="">No project yet (account onboarding only)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  Intended project role
                  <select
                    value={targetProjectRole}
                    disabled={busy}
                    onChange={(e) => {
                      setTargetProjectRole(
                        e.target.value as "Contributor" | "Lead" | "QA" | "Manager",
                      );
                      setPreview(null);
                    }}
                  >
                    <option value="Contributor">Contributor</option>
                    <option value="Lead">Lead</option>
                    <option value="QA">QA</option>
                    <option value="Manager">Manager</option>
                  </select>
                </label>
              </div>

              <label className="field">
                Optional admin welcome note (included in preview &amp; email; plain text only)
                <textarea
                  rows={2}
                  maxLength={600}
                  disabled={busy}
                  value={adminNote}
                  placeholder="Optional welcome message. Do not include client-confidential names, rates, or unconfirmed start dates."
                  onChange={(e) => {
                    setAdminNote(e.target.value);
                    setPreview(null);
                  }}
                />
              </label>

              <p className="text-xs text-muted">
                <ShieldCheck size={13} className="inline mr-1" aria-hidden="true" />
                Verified recipient email and single-use onboarding link cannot be overridden.
                Existing employees keep their current access, password, and signed contracts.
              </p>

              {error && (
                <p role="alert" className="error-box">
                  {error}
                </p>
              )}

              {preview && (
                <div className="space-y-3" aria-label="Onboarding preview">
                  <div className="rounded border p-3 text-sm space-y-2">
                    <strong>Eligibility summary</strong>
                    <p className="text-xs text-muted">
                      {preview.eligibleCount} eligible · {preview.blockedCount} blocked
                      {preview.targetProjectName
                        ? ` · Target: ${preview.targetProjectName} (${preview.targetProjectRole})`
                        : " · Account onboarding only"}
                    </p>
                    {preview.items.map((item) => (
                      <div key={item.applicantId} className="border-t pt-2 space-y-1">
                        <div>
                          <strong>{item.fullName}</strong> ({item.email})
                        </div>
                        <div className="text-xs">
                          Resolution: <strong>{RESOLUTION_LABELS[item.resolution] || item.resolution}</strong> · Email
                          verified: {item.emailVerified ? "Yes" : "No (single-use link will verify both systems)"} ·{" "}
                          {item.portalApplication
                            ? "Careers application · No additional approval needed"
                            : item.consentCurrent ? "Consent current" : item.blockers.includes("consent_withdrawn") ? "Consent withdrawn" : "Awaiting approval"}
                        </div>
                        {item.reuseVerified && (
                          <p className="text-xs">
                            {item.directAssignmentEligible
                              ? "Verified existing employee is eligible for direct assignment. Confirmation email sends only after assignment succeeds."
                              : `Verified existing employee requires additional step(s) before activation${item.unsignedContracts ? ` (${item.unsignedContracts} unsigned agreement(s))` : ""}. An agreement-completion notice will be sent instead of confirming active access.`}
                          </p>
                        )}
                        {item.blockers.length > 0 && (
                          <div className="text-xs text-[var(--danger)]">
                            Blockers: {item.blockers.map(formatOnboardingBlocker).join(", ")}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <ConsentHelp items={preview.items} busy={busy} refresh={runPreview} />
                  <OnboardingEmailPreviewPanel
                    items={preview.items}
                    deliveryChannel={preview.deliveryChannel}
                    formatBlocker={formatOnboardingBlocker}
                  />
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="button small secondary"
                  disabled={busy}
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </button>
                {!preview ? (
                  <button
                    type="button"
                    className="button small"
                    disabled={busy}
                    onClick={() => void runPreview()}
                  >
                    {busy ? (
                      <>
                        <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />{" "}
                        Building preview…
                      </>
                    ) : (
                      "Preview changes & email"
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button small"
                    disabled={busy || !preview.canIssueInvitation || preview.eligibleCount === 0}
                    onClick={() => void confirmSend()}
                  >
                    {busy ? (
                      <>
                        <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />{" "}
                        Sending…
                      </>
                    ) : (
                      confirmLabel
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function BatchReviewOnboardModal({
  applicants,
  onClose,
  onDone,
}: {
  applicants: Array<{
    applicantId: string;
    applicantName: string;
    applicationId?: string | null;
  }>;
  onClose: () => void;
  onDone?: () => void;
}) {
  const [projects, setProjects] = useState<WorkzoneProject[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [projectsError, setProjectsError] = useState("");
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [targetProjectId, setTargetProjectId] = useState("");
  const [targetProjectRole, setTargetProjectRole] = useState<
    "Contributor" | "Lead" | "QA" | "Manager"
  >("Contributor");
  const [adminNote, setAdminNote] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [activeApplicants, setActiveApplicants] = useState(() =>
    applicants.slice(0, 25),
  );
  const [batchOutcome, setBatchOutcome] = useState<BatchOnboardingOutcome | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const batchDialogRef = useDialogA11y(true, onClose, { disabled: busy });

  const ensureProjects = useCallback(async () => {
    if (projectsLoaded || loadingProjects) return;
    setLoadingProjects(true);
    setProjectsError("");
    try {
      const res = await fetch("/api/admin/recruitment/workzone-projects", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load Workzone projects.");
      setProjects(Array.isArray(data.projects) ? data.projects : []);
    } catch (err) {
      setProjectsError(
        err instanceof Error ? err.message : "Could not load Workzone projects.",
      );
    } finally {
      setProjectsLoaded(true);
      setLoadingProjects(false);
    }
  }, [projectsLoaded, loadingProjects]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void ensureProjects();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ensureProjects]);

  const batchList = activeApplicants.slice(0, 25);
  const applicantIds = batchList.map((a) => a.applicantId);
  const applicationMap: Record<string, string> = {};
  for (const a of batchList) {
    if (a.applicationId) applicationMap[a.applicantId] = a.applicationId;
  }

  async function runPreview() {
    if (!applicantIds.length) return;
    setBusy(true);
    setError("");
    setPreview(null);
    setBatchOutcome(null);
    try {
      const res = await fetch("/api/admin/recruitment/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          applicantIds,
          targetProjectId: targetProjectId || null,
          targetProjectRole,
          ...(Object.keys(applicationMap).length ? { applicationMap } : {}),
          ...(adminNote.trim() ? { adminNote: adminNote.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not preview batch onboarding.");
      setPreview(data as PreviewResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmSend() {
    if (!preview || !applicantIds.length) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/recruitment/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          applicantIds,
          targetProjectId: preview.targetProjectId,
          targetProjectRole: preview.targetProjectRole,
          previewHash: preview.previewHash,
          confirmed: true,
          ...(Object.keys(applicationMap).length ? { applicationMap } : {}),
          ...(adminNote.trim() ? { adminNote: adminNote.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start batch onboarding.");
      const outcome = summarizeBatchOnboardingOutcome(data, batchList, preview.items);
      const parts = [
        outcome.invited > 0 ? `${outcome.invited} invitation(s) sent` : "",
        outcome.assignedExisting > 0 ? `${outcome.assignedExisting} existing assigned` : "",
        outcome.agreementRequested > 0 ? `${outcome.agreementRequested} agreement notice(s) sent` : "",
        outcome.skipped.length > 0 ? `${outcome.skipped.length} skipped` : "",
        outcome.reportedFailedCount > 0 ? `${outcome.reportedFailedCount} failed delivery` : "",
      ].filter(Boolean);
      const summary = parts.join(" · ") || "Batch onboarding completed.";
      if (outcome.hasIssues) {
        toast.warning(summary);
        setBatchOutcome(outcome);
        onDone?.();
        return;
      }
      toast.success(summary);
      onDone?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch onboarding failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={batchDialogRef}
        tabIndex={-1}
        className="email-modal wz-preview-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-onboard-title"
      >
        <div className="email-modal-header">
          <div>
            <span className="eyebrow">Workzone Onboarding</span>
            <h2 id="batch-onboard-title">Review &amp; Onboard Selected ({batchList.length})</h2>
            <p className="text-sm text-muted">
              Review each recipient&apos;s personalized email preview and any skipped accounts before confirming.
            </p>
          </div>
          <button
            type="button"
            className="button small secondary"
            disabled={busy}
            aria-label="Close batch onboarding modal"
            onClick={onClose}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4">
          {applicants.length > 25 && (
            <p className="wz-notice-box" role="status">
              Showing the first 25 selected applicants (Workzone batch limit).
            </p>
          )}
          {projectsError && (
            <p role="alert" className="error-box">
              {projectsError}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field">
              Target Workzone project (optional)
              <select
                value={targetProjectId}
                disabled={busy || loadingProjects}
                onFocus={() => void ensureProjects()}
                onChange={(e) => {
                  setTargetProjectId(e.target.value);
                  setPreview(null);
                }}
              >
                <option value="">No project yet (account onboarding only)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Intended project role
              <select
                value={targetProjectRole}
                disabled={busy}
                onChange={(e) => {
                  setTargetProjectRole(
                    e.target.value as "Contributor" | "Lead" | "QA" | "Manager",
                  );
                  setPreview(null);
                }}
              >
                <option value="Contributor">Contributor</option>
                <option value="Lead">Lead</option>
                <option value="QA">QA</option>
                <option value="Manager">Manager</option>
              </select>
            </label>
          </div>

          <label className="field">
            Optional admin welcome note (applied to each eligible email; plain text only)
            <textarea
              rows={2}
              maxLength={600}
              disabled={busy}
              value={adminNote}
              placeholder="Optional welcome message. Do not include client-confidential names, rates, or unconfirmed start dates."
              onChange={(e) => {
                setAdminNote(e.target.value);
                setPreview(null);
              }}
            />
          </label>

          {batchOutcome ? (
            <div className="bulk-result-card space-y-3" role="status" aria-label="Batch onboarding results">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>Batch results</strong>
                <span className="text-xs text-muted">
                  {batchOutcome.succeededCount} succeeded · {batchOutcome.skipped.length} skipped ·{" "}
                  {batchOutcome.reportedFailedCount} failed
                </span>
              </div>
              <p className="text-sm">
                {[
                  batchOutcome.invited > 0 ? `${batchOutcome.invited} invitation email(s) sent` : "",
                  batchOutcome.assignedExisting > 0
                    ? `${batchOutcome.assignedExisting} existing employee(s) assigned`
                    : "",
                  batchOutcome.agreementRequested > 0
                    ? `${batchOutcome.agreementRequested} agreement notice(s) sent`
                    : "",
                  batchOutcome.employeeReviews > 0
                    ? `${batchOutcome.employeeReviews} employee review(s) saved`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || "No new invitations were sent."}
              </p>

              {batchOutcome.skipped.length > 0 && (
                <div className="rounded border p-3 text-xs space-y-1">
                  <strong>Skipped ({batchOutcome.skipped.length})</strong>
                  <ul className="list-disc pl-4 space-y-1">
                    {batchOutcome.skipped.map((entry) => (
                      <li key={entry.applicantId}>
                        <strong>{entry.applicantName}</strong>:{" "}
                        {entry.reasons.map(formatOnboardingBlocker).join(", ")}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {batchOutcome.failed.length > 0 && (
                <div className="error-box text-xs space-y-1">
                  <strong>Failed deliveries ({batchOutcome.failed.length})</strong>
                  <ul className="list-disc pl-4 space-y-1">
                    {batchOutcome.failed.map((entry, idx) => (
                      <li key={entry.applicantId || idx}>
                        <strong>{entry.applicantName}</strong>: {entry.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                {batchOutcome.failed.length > 0 && (
                  <button
                    type="button"
                    className="button small"
                    onClick={() => {
                      setActiveApplicants(
                        batchOutcome.failed.map((f) => ({
                          applicantId: f.applicantId,
                          applicantName: f.applicantName,
                          applicationId: f.applicationId ?? null,
                        })),
                      );
                      setPreview(null);
                      setBatchOutcome(null);
                    }}
                  >
                    Retry failed only ({batchOutcome.failed.length})
                  </button>
                )}
                <button
                  type="button"
                  className="button small secondary"
                  onClick={onClose}
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded border p-3 text-xs space-y-1 max-h-40 overflow-auto">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <strong>Selected recipients ({batchList.length})</strong>
                  <span className="text-muted">Channel: Onboarding email invitation</span>
                </div>
                {batchList.map((a) => (
                  <div key={a.applicantId}>
                    <strong>{a.applicantName}</strong>
                  </div>
                ))}
              </div>

              {error && (
                <p role="alert" className="error-box">
                  {error}
                </p>
              )}

              {preview && (
                <div className="space-y-3" aria-label="Batch onboarding preview">
                  <div className="rounded border p-3 text-sm space-y-2">
                    <strong>Batch eligibility summary</strong>
                    <p className="text-xs text-muted">
                      {preview.eligibleCount} eligible · {preview.blockedCount} skipped/unresolved
                      {preview.targetProjectName
                        ? ` · Target: ${preview.targetProjectName} (${preview.targetProjectRole})`
                        : " · Account onboarding only"}
                    </p>
                  </div>
                  <ConsentHelp items={preview.items} busy={busy} refresh={runPreview} />
                  <OnboardingEmailPreviewPanel
                    items={preview.items}
                    deliveryChannel={preview.deliveryChannel}
                    formatBlocker={formatOnboardingBlocker}
                  />
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="button small secondary"
                  disabled={busy}
                  onClick={onClose}
                >
                  Cancel
                </button>
                {!preview ? (
                  <button
                    type="button"
                    className="button small"
                    disabled={busy}
                    onClick={() => void runPreview()}
                  >
                    {busy ? "Building previews…" : "Preview batch & emails"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button small"
                    disabled={busy || !preview.canIssueInvitation || preview.eligibleCount === 0}
                    onClick={() => void confirmSend()}
                  >
                    {busy
                      ? "Sending…"
                      : preview.canIssueInvitation
                        ? `Confirm & Send (${preview.eligibleCount})`
                        : "Preview only · Invitations paused"}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

