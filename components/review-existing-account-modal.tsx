"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, ShieldCheck, UserCheck, X } from "lucide-react";
import { toast } from "sonner";
import {
  WORKZONE_ACCOUNT_STATUS_LABELS,
  describeWorkzoneReason,
  type WorkzoneAccountDetectionItem,
} from "@/lib/workzone-account-status-shared";
import {
  OnboardingEmailPreviewPanel,
  type OnboardingPreviewCandidate,
} from "./onboarding-email-preview";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

type WorkzoneProject = {
  id: string;
  name: string;
  category: string | null;
  status: string;
};

type PreviewItem = OnboardingPreviewCandidate;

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
  items: PreviewItem[];
};

export function ReviewExistingAccountModal({
  item,
  applicationId,
  onClose,
  onUpdated,
}: {
  item: WorkzoneAccountDetectionItem;
  applicationId?: string | null;
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
}) {
  const [attested, setAttested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [projects, setProjects] = useState<WorkzoneProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [targetProjectId, setTargetProjectId] = useState("");
  const [targetProjectRole, setTargetProjectRole] = useState<
    "Contributor" | "Lead" | "QA" | "Manager"
  >("Contributor");
  const [adminNote, setAdminNote] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const dialogRef = useDialogA11y(true, onClose, { disabled: busy });

  const effectiveApplicationId = applicationId ?? item.shortlistedApplicationId ?? null;
  const wz = item.workzoneAccount;
  const canLink =
    item.status === "existing_requires_binding" &&
    Boolean(wz?.linkReviewEligible && item.applicantId && item.emailVerified && (effectiveApplicationId || item.consentCurrent) && !item.banned);
  const canAssignAdditionalProject =
    item.status === "existing_active_account" &&
    item.verifiedBinding &&
    Boolean(item.applicantId && effectiveApplicationId && !wz?.onboardingId);

  useEffect(() => {
    if (!canAssignAdditionalProject) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoadingProjects(true);
      fetch("/api/admin/recruitment/workzone-projects", { cache: "no-store" })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Could not load Workzone projects.");
          if (!cancelled) setProjects(Array.isArray(data.projects) ? data.projects : []);
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : "Could not load Workzone projects.");
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingProjects(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [canAssignAdditionalProject]);

  async function approveLink() {
    if (!item.applicantId || !wz || !attested || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/recruitment/link-employee", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicantId: item.applicantId,
          employeeId: wz.workzoneUserId,
          employeeName: wz.displayName,
          confirmed: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not approve verified identity binding.");
      toast.success("Verified identity binding saved. Existing Workzone records preserved.");
      setNotice("Verified identity binding approved. Refreshing account details…");
      setAttested(false);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve identity binding.");
    } finally {
      setBusy(false);
    }
  }

  async function runAssignmentPreview() {
    if (!item.applicantId || !effectiveApplicationId || !targetProjectId || busy) return;
    setBusy(true);
    setError("");
    setPreview(null);
    try {
      const res = await fetch("/api/admin/recruitment/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview",
          applicantIds: [item.applicantId],
          targetProjectId,
          targetProjectRole,
          applicationMap: { [item.applicantId]: effectiveApplicationId },
          ...(adminNote.trim() ? { adminNote: adminNote.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not preview project assignment.");
      setPreview(data as PreviewResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not preview assignment.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmAssignmentReview() {
    if (!preview || !item.applicantId || !effectiveApplicationId || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/recruitment/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          applicantIds: [item.applicantId],
          targetProjectId: preview.targetProjectId,
          targetProjectRole: preview.targetProjectRole,
          previewHash: preview.previewHash,
          confirmed: true,
          applicationMap: { [item.applicantId]: effectiveApplicationId },
          ...(adminNote.trim() ? { adminNote: adminNote.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save project assignment review.");
      const result = data.results?.[0];
      if (result?.mailState === "failed") {
        toast.warning(
          `Action saved, but email notification failed (${result.mailError || "delivery_failed"}). Review the Workzone pipeline.`,
        );
      } else if (result?.status === "assigned_existing_employee") {
        toast.success(
          `Project assigned directly! Confirmation email status: ${result.mailState || "sent"}. Existing credentials and contracts preserved.`,
        );
      } else if (result?.status === "agreement_requested") {
        toast.success(
          `Agreement completion notice sent (${result.mailState || "sent"}). Project access remains locked until required agreements are signed.`,
        );
      } else {
        toast.success(
          "Project assignment review saved for existing Workzone employee. No password reset or duplicate account created.",
        );
      }
      await onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save assignment review.");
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
        ref={dialogRef}
        tabIndex={-1}
        className="email-modal wz-review-modal wz-preview-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wz-review-existing-title"
      >
        <div className="email-modal-header">
          <div>
            <span className="eyebrow">Workzone Account Review</span>
            <h2 id="wz-review-existing-title">Review Existing Account</h2>
            <p className="text-sm text-muted">
              {item.applicantName || item.applicantEmail || "Applicant"} ·{" "}
              {WORKZONE_ACCOUNT_STATUS_LABELS[item.status]}
            </p>
          </div>
          <button
            type="button"
            className="button small secondary"
            disabled={busy}
            aria-label="Close existing account review modal"
            onClick={onClose}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="wz-preservation-box">
            <ShieldCheck size={16} aria-hidden="true" />
            <p>
              <strong>Existing Workzone records are preserved:</strong> passwords, signed
              contracts, current project access, roles, and work history are never reset or
              overwritten. No duplicate account will be created.
            </p>
          </div>

          <div className="wz-identity-grid">
            <div className="wz-identity-card">
              <h3>ACES Careers</h3>
              <dl>
                <div>
                  <dt>Name</dt>
                  <dd>{item.applicantName || "Not registered in Careers"}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{item.applicantEmail || "—"}</dd>
                </div>
                <div>
                  <dt>Email verified</dt>
                  <dd>{item.emailVerified ? "Yes" : "No"}</dd>
                </div>
                <div>
                  <dt>Talent-pool consent</dt>
                  <dd>{item.consentCurrent ? "Current" : "Missing / outdated"}</dd>
                </div>
              </dl>
            </div>

            <div className="wz-identity-card">
              <h3>ACES Workzone</h3>
              <dl>
                <div>
                  <dt>Status</dt>
                  <dd>{WORKZONE_ACCOUNT_STATUS_LABELS[item.status]}</dd>
                </div>
                <div>
                  <dt>Account</dt>
                  <dd>{wz ? `${wz.displayName} (${wz.maskedEmail})` : "Hidden until verified"}</dd>
                </div>
                <div>
                  <dt>Identity binding</dt>
                  <dd>{item.verifiedBinding ? "Verified" : "Unlinked / not verified"}</dd>
                </div>
                <div>
                  <dt>Reason</dt>
                  <dd>{describeWorkzoneReason(item.reasonCode)}</dd>
                </div>
              </dl>
            </div>
          </div>

          {notice && <p role="status" className="wz-notice-box">{notice}</p>}
          {error && <p role="alert" className="error-box">{error}</p>}

          {item.status === "existing_requires_binding" && (
            <div className="wz-section-card">
              <h3>Safe identity binding</h3>
              {canLink ? (
                <>
                  <p className="text-sm">
                    Email normalization found a potential match with an existing active Workzone
                    employee. Verify that both records represent the same person before approving
                    the binding.
                  </p>
                  <label className="wz-attest-label">
                    <input
                      type="checkbox"
                      checked={attested}
                      disabled={busy}
                      onChange={(e) => setAttested(e.target.checked)}
                    />
                    <span>
                      I confirm that <strong>{item.applicantName}</strong> ({item.applicantEmail})
                      and Workzone employee <strong>{wz?.displayName}</strong> ({wz?.maskedEmail})
                      are the same person. Preserve their existing password, signed contracts,
                      roles, and history.
                    </span>
                  </label>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      className="button small"
                      disabled={busy || !attested}
                      onClick={() => void approveLink()}
                    >
                      {busy ? (
                        <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <UserCheck size={14} aria-hidden="true" />
                      )}
                      Approve Verified Identity Binding
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted">
                  Identity binding cannot be approved automatically yet. Ensure the candidate has a
                  Careers account with a verified email, a matching application, no active
                  onboarding conflict, and is not banned or already linked to another record.
                </p>
              )}
            </div>
          )}

          {item.status === "existing_active_account" && wz && (
            <div className="wz-section-card space-y-3">
              <h3>Verified employee summary</h3>
              <p className="text-sm">
                <strong>Contracts:</strong> {wz.signedContractCount} signed ·{" "}
                {wz.unsignedContractCount} remaining unsigned
              </p>
              <div>
                <strong className="text-sm">Current project assignments ({wz.assignedProjectCount})</strong>
                {wz.assignedProjects.length ? (
                  <ul className="wz-project-list">
                    {wz.assignedProjects.map((p) => (
                      <li key={p.projectId}>
                        <span>{p.name}</span>
                        <small>{p.role}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">No active project assignments yet.</p>
                )}
              </div>

              {wz.onboardingId && (
                <p className="text-sm">
                  An additional project review is already in progress (
                  <strong>{wz.onboardingStatus?.replaceAll("_", " ")}</strong>). Complete it in
                  Workzone Recruitment.
                </p>
              )}

              {canAssignAdditionalProject && (
                <div className="space-y-3 border-t pt-3">
                  <strong className="text-sm">Assign additional project</strong>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="field">
                      Target Workzone project
                      <select
                        value={targetProjectId}
                        disabled={busy || loadingProjects}
                        onChange={(e) => {
                          setTargetProjectId(e.target.value);
                          setPreview(null);
                        }}
                      >
                        <option value="">Select an active project</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      Project role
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
                    Optional admin welcome note (plain text only)
                    <textarea
                      rows={2}
                      maxLength={600}
                      disabled={busy}
                      value={adminNote}
                      placeholder="Optional note. Do not include client-confidential names, rates, or unconfirmed start dates."
                      onChange={(e) => {
                        setAdminNote(e.target.value);
                        setPreview(null);
                      }}
                    />
                  </label>

                  {preview && (
                    <div className="space-y-3">
                      <div className="rounded border p-3 text-sm space-y-1">
                        <strong>Assignment preview</strong>
                        <p className="text-xs text-muted">
                          {preview.eligibleCount} eligible · {preview.blockedCount} blocked
                          {preview.targetProjectName
                            ? ` · ${preview.targetProjectName} (${preview.targetProjectRole})`
                            : ""}
                        </p>
                        {preview.items.map((p) => (
                          <div key={p.applicantId} className="text-xs">
                            {p.reuseVerified
                              ? p.directAssignmentEligible
                                ? "Eligible for direct assignment. Confirmation email sends only after assignment succeeds."
                                : `Agreement required before activation${p.unsignedContracts ? ` (${p.unsignedContracts} unsigned contract(s) remain)` : ""}. An agreement-completion notice will be sent instead of granting active access.`
                              : null}
                            {p.blockers.length > 0 && (
                              <div className="text-[var(--danger)]">
                                Blockers: {p.blockers.join(", ")}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                      <OnboardingEmailPreviewPanel
                        items={preview.items}
                        deliveryChannel={preview.deliveryChannel}
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap justify-end gap-2">
                    {!preview ? (
                      <button
                        type="button"
                        className="button small"
                        disabled={busy || !targetProjectId}
                        onClick={() => void runAssignmentPreview()}
                      >
                        {busy ? "Building preview…" : "Preview assignment & email"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="button small"
                        disabled={busy || preview.eligibleCount === 0}
                        onClick={() => void confirmAssignmentReview()}
                      >
                        {busy
                          ? "Saving…"
                          : preview.items[0]?.directAssignmentEligible
                            ? "Confirm Assignment & Send Confirmation"
                            : "Request Agreement & Send Notice"}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!canAssignAdditionalProject && !wz.onboardingId && (
                <p className="text-sm text-muted">
                  Open this employee’s Careers application to initiate an additional project
                  assignment review without sending a new account invitation.
                </p>
              )}
            </div>
          )}

          {item.status === "pending_onboarding" && (
            <div className="wz-section-card">
              <h3>Onboarding already in progress</h3>
              <p className="text-sm">
                This applicant already has a pending Workzone onboarding record
                {wz?.onboardingStatus
                  ? ` (${wz.onboardingStatus.replaceAll("_", " ")})`
                  : ""}
                . Do not create a duplicate account. Open Workzone → Team → Recruitment to track
                verification, contract signature, or activation.
              </p>
            </div>
          )}

          {item.status === "inactive_account" && (
            <div className="wz-section-card">
              <h3>Inactive Workzone account</h3>
              <p className="text-sm">
                An existing Workzone account matches this identity but is currently inactive,
                deleted, or offboarded ({describeWorkzoneReason(item.reasonCode)}). Do not create a
                duplicate account. Review account status and reactivation policy in Workzone.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              className="button small secondary"
              disabled={busy}
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
