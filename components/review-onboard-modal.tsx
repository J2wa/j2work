"use client";

import { useState } from "react";
import { LoaderCircle, ShieldCheck, UserPlus, X } from "lucide-react";
import { toast } from "sonner";

type WorkzoneProject = {
  id: string;
  name: string;
  category: string | null;
  status: string;
};

type PreviewItem = {
  applicantId: string;
  fullName: string;
  email: string;
  eligible: boolean;
  reuseVerified?: boolean;
  unsignedContracts?: number;
  resolution: "new_pending_account" | "existing_verified_link" | "conflict_ambiguous" | "blocked";
  existingWorkzoneUserId: string | null;
  emailVerified: boolean;
  consentCurrent: boolean;
  blockers: string[];
};

type PreviewResponse = {
  previewHash: string;
  canIssueInvitation: boolean;
  targetProjectId: string | null;
  targetProjectName: string | null;
  targetProjectRole: string;
  eligibleCount: number;
  blockedCount: number;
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

const RESOLUTION_LABELS: Record<PreviewItem["resolution"], string> = {
  new_pending_account: "New pending account",
  existing_verified_link: "Existing employee",
  conflict_ambiguous: "Blocked: ambiguous match",
  blocked: "Blocked",
};

export function ReviewOnboardButton({
  applicantId,
  applicantName,
  shortlisted,
  applicationId,
  onboardingStatus,
  onboardingProjectName,
  onDone,
}: {
  applicantId: string;
  applicantName: string;
  shortlisted: boolean;
  applicationId: string;
  onboardingStatus?: string | null;
  onboardingProjectName?: string | null;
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
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function openModal() {
    setPreview(null);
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
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start onboarding.");
      if (data.results?.[0]?.status === "employee_review") {
        toast.success("Employee review saved. Current access is unchanged. Complete any remaining requirements in Workzone.");
        setOpen(false);
        setPreview(null);
        onDone?.();
        return;
      }
      if (data.results?.[0]?.mailState !== "sent" && data.results?.[0]?.mailState !== "mock_sent") {
        setPreview(null);
        onDone?.();
        throw new Error("Invitation delivery was not confirmed. Check the Workzone pipeline before retrying.");
      }
      toast.success(
        `Onboarding invitation prepared for ${applicantName}. Project access stays blocked until all gates pass.`,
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

  return (
    <>
      {onboardingStatus && (
        <small>
          Workzone onboarding: <strong>{ONBOARDING_LABELS[onboardingStatus] || onboardingStatus}</strong>
          {onboardingProjectName ? ` · ${onboardingProjectName}` : ""}
        </small>
      )}
      {shortlisted && !activeOnboarding && (
        <button
          type="button"
          className="button small"
          onClick={() => void openModal()}
        >
          <UserPlus size={14} aria-hidden="true" /> {onboardingStatus === "active_assigned" ? "Review additional project" : "Review & Onboard"}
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
            className="email-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`onboard-title-${applicationId}`}
          >
            <div className="email-modal-header">
              <div>
                <h2 id={`onboard-title-${applicationId}`}>Review &amp; Onboard</h2>
                <p className="text-sm text-muted">
                  {applicantName} · Review identity and remaining requirements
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

              <p className="text-xs text-muted">
                <ShieldCheck size={13} className="inline mr-1" aria-hidden="true" />
                Existing employees keep their current access, password and signed contracts.
                Only missing requirements and approval for the new assignment remain.
              </p>

              {error && (
                <p role="alert" className="error-box">
                  {error}
                </p>
              )}

              {preview && (
                <div className="rounded border p-3 text-sm space-y-2" aria-label="Onboarding preview">
                  <strong>Preview proposed changes</strong>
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
                        Resolution: <strong>{RESOLUTION_LABELS[item.resolution]}</strong> · Email
                        verified: {item.emailVerified ? "Yes" : "No (link will verify)"} · Consent:{" "}
                        {item.consentCurrent ? "Current" : "Missing/invalid"}
                      </div>
                      {item.reuseVerified && <p>Verified account. No invitation will be sent. {item.unsignedContracts ? `${item.unsignedContracts} unsigned agreement(s) remain.` : "Ready for administrator review."}</p>}
                      {item.blockers.includes("existing_email_unlinked_requires_binding") &&
                        <p>Open Team → Recruitment in Workzone to review and link the employee first.</p>}
                      {item.blockers.length > 0 && (
                        <div className="text-xs text-red-600">
                          Blockers: {item.blockers.join(", ")}
                        </div>
                      )}
                    </div>
                  ))}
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
                        Checking…
                      </>
                    ) : (
                      "Preview changes"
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
                      preview.items[0]?.reuseVerified ? "Confirm employee review" : preview.canIssueInvitation ? "Confirm & Send Onboarding Link" : "Preview only · Invitations paused"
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
