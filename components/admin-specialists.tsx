"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  ATTEMPT_STATUS_LABELS,
  CALIBRATION_ATTEMPT_STATUSES,
  CALIBRATION_DOMAINS,
  CALIBRATION_EXAMS,
  CREDENTIAL_SUGGESTIONS,
  QUALITY_TIERS,
  QUALITY_TIER_LABELS,
  SHIFT_AVAILABILITIES,
  SHIFT_LABELS,
  type CalibrationAttemptStatus,
  type CalibrationDomain,
  type QualityTier,
  type ShiftAvailability,
} from "@/lib/calibration-catalog";
import type { SpecialistBenchRow } from "@/lib/admin-specialists";
import { VerificationBadge } from "./verification-badge";
import {
  mapCalibrationDomainToBadgeId,
  qualityTierToBadgeTier,
} from "@/lib/verification-badges";

function formatManilaDate(iso: string) {
  return new Date(iso).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  });
}

export function SpecialistReviewPanel({
  specialist,
}: {
  specialist: SpecialistBenchRow;
}) {
  const router = useRouter();
  const [primaryDomain, setPrimaryDomain] = useState<CalibrationDomain>(
    specialist.primaryDomain,
  );
  const [qualityTier, setQualityTier] = useState<QualityTier>(
    specialist.qualityTier,
  );
  const [credentialType, setCredentialType] = useState(
    specialist.credentialType ?? "",
  );
  const [credentialVerified, setCredentialVerified] = useState(
    specialist.credentialVerified,
  );
  const [ndaSigned, setNdaSigned] = useState(specialist.ndaSigned);
  const [shiftAvailability, setShiftAvailability] = useState<ShiftAvailability>(
    specialist.shiftAvailability,
  );
  const [iaaScore, setIaaScore] = useState(
    specialist.iaaScore != null ? String(specialist.iaaScore) : "",
  );
  const [podReady, setPodReady] = useState(specialist.podReady);
  const [reviewerNotes, setReviewerNotes] = useState(
    specialist.reviewerNotes ?? "",
  );
  const [attemptStatuses, setAttemptStatuses] = useState<
    Record<string, CalibrationAttemptStatus>
  >(() =>
    Object.fromEntries(specialist.attempts.map((a) => [a.id, a.status])),
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAttemptId, setSavingAttemptId] = useState<string | null>(null);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const parsedIaa =
      iaaScore.trim() === "" ? null : Number.parseInt(iaaScore.trim(), 10);
    if (
      parsedIaa !== null &&
      (!Number.isInteger(parsedIaa) || parsedIaa < 0 || parsedIaa > 100)
    ) {
      toast.error("IAA score must be a whole number from 0 to 100.");
      return;
    }

    setSavingProfile(true);
    try {
      const response = await fetch(
        `/api/admin/specialists/${specialist.applicantId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            primaryDomain,
            qualityTier,
            credentialType: credentialType.trim() || null,
            credentialVerified,
            ndaSigned,
            shiftAvailability,
            iaaScore: parsedIaa,
            podReady,
            reviewerNotes: reviewerNotes.trim() || null,
          }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not update specialist profile.");
      }
      toast.success(`Updated ${specialist.applicantName}.`);
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save changes.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function updateAttemptStatus(attemptId: string) {
    const status = attemptStatuses[attemptId];
    if (!status) return;
    setSavingAttemptId(attemptId);
    try {
      const response = await fetch(
        `/api/admin/specialists/attempts/${attemptId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not update attempt status.");
      }
      toast.success("Calibration attempt status updated.");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update attempt status.",
      );
    } finally {
      setSavingAttemptId(null);
    }
  }

  return (
    <div className="bench-review-drawer">
      <div className="bench-review-grid">
        {/* Left: Submitted Calibration Attempts & Written Rationales */}
        <div className="bench-review-column">
          <div className="bench-review-head">
            <ClipboardCheck size={16} aria-hidden="true" />
            <h3>
              Calibration attempts & written rationales (
              {specialist.attempts.length})
            </h3>
          </div>

          {specialist.attempts.length === 0 ? (
            <p className="text-muted">No calibration attempts submitted yet.</p>
          ) : (
            <div className="bench-attempts-list">
              {specialist.attempts.map((attempt) => (
                <div key={attempt.id} className="bench-attempt-item">
                  <div className="bench-attempt-meta">
                    <div>
                      <strong>{CALIBRATION_EXAMS[attempt.domain].title}</strong>
                      <span>
                        Submitted {formatManilaDate(attempt.createdAt)}
                        {attempt.reviewedAt
                          ? ` · Reviewed ${formatManilaDate(attempt.reviewedAt)}`
                          : ""}
                      </span>
                    </div>
                    <div className="calibration-attempt-badges">
                      <span className="calibration-score-pill">
                        {attempt.objectiveScore}/{attempt.maxScore}
                      </span>
                      <span className={`status-badge attempt-${attempt.status}`}>
                        {ATTEMPT_STATUS_LABELS[attempt.status]}
                      </span>
                    </div>
                  </div>

                  <div className="bench-rationale-box">
                    <span className="bench-rationale-label">
                      Written adjudication rationale
                    </span>
                    <p>{attempt.rationaleText}</p>
                  </div>

                  <div className="bench-attempt-controls">
                    <label className="sr-only" htmlFor={`attempt-${attempt.id}`}>
                      Attempt status
                    </label>
                    <select
                      id={`attempt-${attempt.id}`}
                      value={attemptStatuses[attempt.id] ?? attempt.status}
                      onChange={(e) =>
                        setAttemptStatuses((prev) => ({
                          ...prev,
                          [attempt.id]: e.target
                            .value as CalibrationAttemptStatus,
                        }))
                      }
                    >
                      {CALIBRATION_ATTEMPT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {ATTEMPT_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="button small secondary"
                      disabled={savingAttemptId === attempt.id}
                      onClick={() => updateAttemptStatus(attempt.id)}
                    >
                      {savingAttemptId === attempt.id ? (
                        <LoaderCircle size={14} className="animate-spin" />
                      ) : (
                        "Update attempt"
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Tiering, Verification, IAA & Pod Readiness */}
        <form className="bench-review-column" onSubmit={saveProfile}>
          <div className="bench-review-head">
            <ShieldCheck size={16} aria-hidden="true" />
            <h3>Specialist tiering & pod readiness</h3>
          </div>

          <div className="bench-form-grid">
            <label className="field">
              Quality tier
              <select
                value={qualityTier}
                onChange={(e) => setQualityTier(e.target.value as QualityTier)}
              >
                {QUALITY_TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    {QUALITY_TIER_LABELS[tier]}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              Primary domain
              <select
                value={primaryDomain}
                onChange={(e) =>
                  setPrimaryDomain(e.target.value as CalibrationDomain)
                }
              >
                {CALIBRATION_DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {CALIBRATION_EXAMS[d].shortTitle}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              Shift availability
              <select
                value={shiftAvailability}
                onChange={(e) =>
                  setShiftAvailability(e.target.value as ShiftAvailability)
                }
              >
                {SHIFT_AVAILABILITIES.map((shift) => (
                  <option key={shift} value={shift}>
                    {SHIFT_LABELS[shift]}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              IAA score (0–100%)
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                placeholder="e.g., 94"
                value={iaaScore}
                onChange={(e) => setIaaScore(e.target.value)}
              />
            </label>
          </div>

          <label className="field">
            Credential / license
            <input
              list={`cred-${specialist.applicantId}`}
              value={credentialType}
              onChange={(e) => setCredentialType(e.target.value)}
              placeholder="e.g., PRC MD, Bar-Admitted Attorney, CPA"
              maxLength={120}
            />
            <datalist id={`cred-${specialist.applicantId}`}>
              {CREDENTIAL_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </label>

          <div className="bench-checkbox-row">
            <label className="bench-checkbox">
              <input
                type="checkbox"
                checked={credentialVerified}
                onChange={(e) => setCredentialVerified(e.target.checked)}
              />
              <span>Credential verified</span>
            </label>
            <label className="bench-checkbox">
              <input
                type="checkbox"
                checked={ndaSigned}
                onChange={(e) => setNdaSigned(e.target.checked)}
              />
              <span>NDA signed</span>
            </label>
            <label className="bench-checkbox bench-checkbox-pod">
              <input
                type="checkbox"
                checked={podReady}
                onChange={(e) => setPodReady(e.target.checked)}
              />
              <span>Pod-Ready (deployable &lt;48h)</span>
            </label>
          </div>

          <label className="field">
            Internal reviewer notes
            <textarea
              rows={3}
              value={reviewerNotes}
              onChange={(e) => setReviewerNotes(e.target.value)}
              placeholder="Document credential verification ID, IAA audit sample, or pod assignment fit..."
              maxLength={4000}
            />
          </label>

          <div className="bench-save-row">
            <button
              type="submit"
              className="button small"
              disabled={savingProfile}
            >
              {savingProfile ? (
                <>
                  <LoaderCircle size={14} className="animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <CheckCircle2 size={14} aria-hidden="true" />
                  Save specialist review
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminSpecialistsBench({
  specialists,
}: {
  specialists: SpecialistBenchRow[];
}) {
  const [expandedId, setExpandedId] = useState<string | null>(
    specialists[0]?.applicantId ?? null,
  );

  if (specialists.length === 0) {
    return (
      <div className="empty-state">
        <h2>No calibrated specialists match these filters</h2>
        <p>
          Adjust your domain, quality tier, shift, or pod-ready filters, or
          invite applicants to complete their domain exam at{" "}
          <code>/calibration</code>.
        </p>
      </div>
    );
  }

  return (
    <div className="bench-list">
      {specialists.map((s) => {
        const isOpen = expandedId === s.applicantId;
        const latest = s.attempts[0];
        return (
          <article
            key={s.profileId}
            className={`panel bench-card ${s.podReady ? "pod-ready" : ""}`}
          >
            <div className="bench-card-header">
              <div className="bench-card-identity">
                <div className="flex items-center gap-3">
                  <VerificationBadge
                    variant="token"
                    kind="domain"
                    id={mapCalibrationDomainToBadgeId(s.primaryDomain)}
                    tier={qualityTierToBadgeTier(s.qualityTier)}
                    size={44}
                  />
                  <div className="min-w-0">
                    <div className="bench-card-name-row">
                      <strong>{s.applicantName}</strong>
                      <span className={`status-badge tier-${s.qualityTier}`}>
                        {QUALITY_TIER_LABELS[s.qualityTier]}
                      </span>
                      {s.podReady && (
                        <span className="status-badge shortlisted">Pod-Ready</span>
                      )}
                    </div>
                    <span className="bench-card-sub">
                      {s.applicantEmail}
                      {s.credentialType ? ` · ${s.credentialType}` : ""}
                      {s.hasResume ? " · Resume on file" : ""}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bench-card-metrics">
                <div className="bench-metric">
                  <span>Domain</span>
                  <strong>{CALIBRATION_EXAMS[s.primaryDomain].shortTitle}</strong>
                </div>
                <div className="bench-metric">
                  <span>Shift</span>
                  <strong>{SHIFT_LABELS[s.shiftAvailability]}</strong>
                </div>
                <div className="bench-metric">
                  <span>Calibration</span>
                  <strong>
                    {s.calibrationScore != null
                      ? `${s.calibrationScore}/100`
                      : "—"}
                  </strong>
                </div>
                <div className="bench-metric">
                  <span>IAA</span>
                  <strong>{s.iaaScore != null ? `${s.iaaScore}%` : "—"}</strong>
                </div>
                <div className="bench-metric">
                  <span>Clearance</span>
                  <div className="bench-clearance-pills">
                    <span
                      className={`bench-mini-pill ${s.credentialVerified ? "ok" : ""}`}
                    >
                      {s.credentialVerified ? "Cred ✓" : "Cred —"}
                    </span>
                    <span
                      className={`bench-mini-pill ${s.ndaSigned ? "ok" : ""}`}
                    >
                      {s.ndaSigned ? "NDA ✓" : "NDA —"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bench-card-action">
                {latest && (
                  <span className={`status-badge attempt-${latest.status}`}>
                    Latest: {ATTEMPT_STATUS_LABELS[latest.status]}
                  </span>
                )}
                <button
                  type="button"
                  className="button small secondary"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setExpandedId(isOpen ? null : s.applicantId)
                  }
                >
                  {isOpen ? (
                    <>
                      Close review <ChevronUp size={15} aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      Inspect &amp; tier{" "}
                      <ChevronDown size={15} aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {isOpen && <SpecialistReviewPanel specialist={s} />}
          </article>
        );
      })}
    </div>
  );
}
