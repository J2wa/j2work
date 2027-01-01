"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  ATTEMPT_STATUS_LABELS,
  CALIBRATION_DOMAINS,
  CALIBRATION_EXAMS,
  CREDENTIAL_SUGGESTIONS,
  QUALITY_TIER_LABELS,
  SHIFT_AVAILABILITIES,
  SHIFT_LABELS,
  type CalibrationAttemptStatus,
  type CalibrationDomain,
  type QualityTier,
  type ShiftAvailability,
} from "@/lib/calibration-catalog";
import { VerificationBadge } from "./verification-badge";
import {
  mapCalibrationDomainToBadgeId,
  qualityTierToBadgeTier,
} from "@/lib/verification-badges";
import {
  DOMAIN_PROOF_STATUS_LABELS,
  evaluateDomainGate,
  isDomainProofRequired,
  type ApplicantDomainProofDTO,
} from "@/lib/assessment-gates";
import { ProfilePhotoUploader } from "./profile-photo-uploader";
import { DomainProofPanel } from "./domain-proof-panel";

export interface ApplicantSpecialistProfile {
  id: string;
  primaryDomain: CalibrationDomain;
  qualityTier: QualityTier;
  credentialType: string | null;
  credentialVerified: boolean;
  ndaSigned: boolean;
  shiftAvailability: ShiftAvailability;
  calibrationScore: number | null;
  iaaScore: number | null;
  podReady: boolean;
  updatedAt: string;
}

export interface ApplicantCalibrationAttempt {
  id: string;
  domain: CalibrationDomain;
  objectiveScore: number;
  maxScore: number;
  rationaleText: string;
  status: CalibrationAttemptStatus;
  reviewedAt: string | null;
  createdAt: string;
}

interface SubmissionSummary {
  correctCount: number;
  totalQuestions: number;
  objectiveScore: number;
  maxScore: number;
  status: CalibrationAttemptStatus;
  qualityTier: QualityTier;
  promoted: boolean;
}

function formatManilaDate(iso: string) {
  return new Date(iso).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  });
}

export function CalibrationWorkspace({
  requestedDomain,
  returnPath,
  applicantName = "Applicant",
  initialHasProfilePhoto = true,
  basicProfile = { ok: true, missing: [] },
  initialDomainProofs = [],
  initialProfile,
  initialAttempts,
}: {
  requestedDomain?: CalibrationDomain;
  returnPath?: string;
  applicantName?: string;
  initialHasProfilePhoto?: boolean;
  basicProfile?: { ok: boolean; missing: string[] };
  initialDomainProofs?: ApplicantDomainProofDTO[];
  initialProfile: ApplicantSpecialistProfile | null;
  initialAttempts: ApplicantCalibrationAttempt[];
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<ApplicantSpecialistProfile | null>(
    initialProfile,
  );
  const [attempts, setAttempts] =
    useState<ApplicantCalibrationAttempt[]>(initialAttempts);
  const [hasPhoto, setHasPhoto] = useState(initialHasProfilePhoto);
  const [domainProofs, setDomainProofs] =
    useState<ApplicantDomainProofDTO[]>(initialDomainProofs);

  const [domain, setDomain] = useState<CalibrationDomain>(
    requestedDomain ?? initialProfile?.primaryDomain ?? "medical_clinical",
  );
  const [credentialType, setCredentialType] = useState<string>(() => {
    if (initialProfile?.credentialType) return initialProfile.credentialType;
    const startDomain =
      requestedDomain ?? initialProfile?.primaryDomain ?? "medical_clinical";
    const startProof = initialDomainProofs.find((p) => p.domain === startDomain);
    return startProof?.status === "approved" ? startProof.credentialTitle : "";
  });
  const [shiftAvailability, setShiftAvailability] = useState<ShiftAvailability>(
    initialProfile?.shiftAvailability ?? "manila_overnight",
  );
  const [answers, setAnswers] = useState<Record<string, "A" | "B" | "C" | "D">>(
    {},
  );
  const [rationaleText, setRationaleText] = useState("");
  const [pendingSwitchDomain, setPendingSwitchDomain] =
    useState<CalibrationDomain | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [lastResult, setLastResult] = useState<SubmissionSummary | null>(null);

  const exam = CALIBRATION_EXAMS[domain];
  const answeredCount = exam.questions.filter((q) => Boolean(answers[q.id])).length;
  const rationaleLength = rationaleText.trim().length;
  const rationaleReady = rationaleLength >= 60;
  const totalSteps = exam.questions.length + 1;
  const completedSteps = answeredCount + (rationaleReady ? 1 : 0);
  const progressPct = Math.round((completedSteps / totalSteps) * 100);

  function getDomainProof(targetDomain: CalibrationDomain) {
    return domainProofs.find((p) => p.domain === targetDomain) ?? null;
  }

  function getDomainGate(targetDomain: CalibrationDomain) {
    const targetProof = getDomainProof(targetDomain);
    const alreadyPassed = attempts.some(
      (a) => a.domain === targetDomain && a.status === "passed",
    );
    const failedTimestampsMs = attempts
      .filter((a) => a.domain === targetDomain && a.status === "failed")
      .map((a) => new Date(a.createdAt).getTime());
    return evaluateDomainGate({
      domain: targetDomain,
      hasProfilePhoto: hasPhoto,
      basicProfile,
      proofStatus: targetProof?.status ?? null,
      failedTimestampsMs,
      alreadyPassedDomain: alreadyPassed,
      specialistCredentialVerified:
        profile?.primaryDomain === targetDomain
          ? profile.credentialVerified
          : false,
    });
  }

  const activeProof = getDomainProof(domain);
  const activeGate = getDomainGate(domain);
  const proofRequiredForActive = isDomainProofRequired(domain);
  const examIsUnlocked =
    hasPhoto &&
    !(proofRequiredForActive && !activeGate.allowed) &&
    activeGate.reason !== "profile_details_required" &&
    activeGate.reason !== "cooldown";

  function handleProofUpdated(nextProof: ApplicantDomainProofDTO) {
    setDomainProofs((prev) => [
      ...prev.filter((p) => p.domain !== nextProof.domain),
      nextProof,
    ]);
  }

  function applyDomainSwitch(next: CalibrationDomain) {
    setDomain(next);
    setAnswers({});
    setRationaleText("");
    setError("");
    setPendingSwitchDomain(null);
    if (!credentialType.trim()) {
      const nextProof = getDomainProof(next);
      if (nextProof?.status === "approved" && nextProof.credentialTitle) {
        setCredentialType(nextProof.credentialTitle);
      }
    }
  }

  function selectDomain(next: CalibrationDomain) {
    if (next === domain) {
      setPendingSwitchDomain(null);
      return;
    }
    if (examIsUnlocked && (answeredCount > 0 || rationaleLength >= 10)) {
      setPendingSwitchDomain(next);
      return;
    }
    applyDomainSwitch(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (answeredCount < exam.questions.length) {
      setError(
        `Please answer all ${exam.questions.length} scenario questions before submitting.`,
      );
      return;
    }
    if (rationaleLength < 60) {
      setError(
        "Please write at least 60 characters for the written adjudication rationale.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/calibration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain,
          credentialType: credentialType.trim() || null,
          shiftAvailability,
          answers,
          rationaleText: rationaleText.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not submit calibration exam.");
      }

      setProfile(data.profile);
      setAttempts((prev) => [data.attempt, ...prev]);
      setLastResult(data.summary);
      toast.success(
        data.summary.promoted
          ? "Calibration passed — your tier is now Calibrated."
          : `Calibration submitted (${data.summary.objectiveScore}/${data.summary.maxScore}).`,
      );
      router.refresh();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not submit calibration exam.";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="calibration-stack">
      {/* Current Specialist Readiness Summary */}
      <section className="calibration-summary-grid" aria-label="Calibration status">
        <div className="panel calibration-stat">
          <span>Quality tier</span>
          <strong>
            {profile ? QUALITY_TIER_LABELS[profile.qualityTier] : "Applicant"}
          </strong>
          <small>
            {profile?.podReady
              ? "Pod-Ready for client deployment"
              : "Pass ≥ 80/100 to earn Calibrated status"}
          </small>
        </div>
        <div className="panel calibration-stat">
          <span>Best calibration score</span>
          <strong>
            {profile?.calibrationScore != null
              ? `${profile.calibrationScore}/100`
              : "—"}
          </strong>
          <small>
            {attempts.length}{" "}
            {attempts.length === 1 ? "attempt" : "attempts"} submitted
          </small>
        </div>
        <div className="panel calibration-stat">
          <span>IAA benchmark</span>
          <strong>
            {profile?.iaaScore != null ? `${profile.iaaScore}%` : "Pending"}
          </strong>
          <small>Assigned during specialist pod adjudication</small>
        </div>
        <div className="panel calibration-stat">
          <span>Verification & NDA</span>
          <div className="calibration-checks">
            <span
              className={`status-badge ${profile?.credentialVerified ? "shortlisted" : "not_selected"}`}
            >
              {profile?.credentialVerified ? "Credential verified" : "Unverified"}
            </span>
            <span
              className={`status-badge ${profile?.ndaSigned ? "shortlisted" : "not_selected"}`}
            >
              {profile?.ndaSigned ? "NDA signed" : "NDA pending"}
            </span>
          </div>
        </div>
      </section>

      {lastResult && (
        <div
          className={`panel calibration-result-banner ${lastResult.status}`}
          role="status"
        >
          <div className="calibration-result-head">
            <div className="calibration-result-title">
              {lastResult.status === "passed" ? (
                <VerificationBadge
                  variant="hero"
                  kind="domain"
                  id={mapCalibrationDomainToBadgeId(domain)}
                  tier={qualityTierToBadgeTier(lastResult.qualityTier)}
                  size={132}
                  unlocking={true}
                />
              ) : (
                <Award size={22} aria-hidden="true" />
              )}
              <div>
                <h2>
                  {lastResult.status === "passed" ? (
                    <CheckCircle2
                      size={18}
                      className="inline mr-1.5 align-[-3px]"
                      aria-hidden="true"
                    />
                  ) : null}
                  Score: {lastResult.objectiveScore}/{lastResult.maxScore} (
                  {lastResult.correctCount}/{lastResult.totalQuestions} correct)
                </h2>
                <p>
                  Status:{" "}
                  <strong>{ATTEMPT_STATUS_LABELS[lastResult.status]}</strong> ·
                  Current tier:{" "}
                  <strong>{QUALITY_TIER_LABELS[lastResult.qualityTier]}</strong>
                  {lastResult.promoted
                    ? " — Auto-promoted from Applicant to Calibrated!"
                    : ""}
                </p>
              </div>
            </div>
            <span className={`status-badge attempt-${lastResult.status}`}>
              {ATTEMPT_STATUS_LABELS[lastResult.status]}
            </span>
          </div>
          <p className="mt-2 text-muted">
            Your written adjudication rationale has been recorded for our
            specialist review leads. Verification, NDA clearance, and IAA
            scoring are completed by the ACES recruitment team.
          </p>
          {returnPath ? (
            <div className="mt-4">
              <Link href={returnPath} className="button small">
                <ArrowLeft size={15} aria-hidden="true" /> Return to application
              </Link>
            </div>
          ) : null}
        </div>
      )}

      {!hasPhoto ? (
        <ProfilePhotoUploader
          name={applicantName}
          initialHasPhoto={false}
          variant="gate"
          context="Domain & Skill Assessments"
          onUploaded={() => setHasPhoto(true)}
        />
      ) : null}

      {/* Domain Selector */}
      <section className="panel" aria-labelledby="select-domain-heading">
        <div className="calibration-section-head">
          <div>
            <span className="eyebrow">Step 1 · Practice Selection</span>
            <h2 id="select-domain-heading">Choose your calibration domain</h2>
          </div>
          <span className="calibration-meta-pill">
            <Clock size={14} aria-hidden="true" /> ~{exam.estimatedMinutes} min
            · Pass ≥ {exam.passingScore}/100
          </span>
        </div>

        <div className="calibration-domain-grid" role="tablist">
          {CALIBRATION_DOMAINS.map((key, idx) => {
            const item = CALIBRATION_EXAMS[key];
            const selected = key === domain;
            const passedThisDomain = attempts.some(
              (a) => a.domain === key && a.status === "passed",
            );
            const cardBadgeTier =
              profile?.primaryDomain === key && profile.qualityTier !== "applicant"
                ? qualityTierToBadgeTier(profile.qualityTier)
                : passedThisDomain
                  ? "calibrated"
                  : "locked";
            const proofNeeded = isDomainProofRequired(key);
            const domProof = getDomainProof(key);
            const gatePillText = proofNeeded
              ? passedThisDomain ||
                (profile?.primaryDomain === key && profile.credentialVerified) ||
                domProof?.status === "approved"
                ? "Proof approved"
                : domProof
                  ? DOMAIN_PROOF_STATUS_LABELS[domProof.status]
                  : "Proof required"
              : "Open skill track";
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => selectDomain(key)}
                className={`calibration-domain-card ${selected ? "selected" : ""}`}
              >
                <div className="calibration-domain-top">
                  <div className="flex items-center gap-2.5">
                    <VerificationBadge
                      variant="token"
                      kind="domain"
                      id={mapCalibrationDomainToBadgeId(key)}
                      tier={cardBadgeTier}
                      size={46}
                      delayIndex={idx}
                    />
                    <span className="eyebrow">{item.practiceCode}</span>
                  </div>
                  <span
                    className={`status-badge ${
                      gatePillText === "Proof approved"
                        ? "shortlisted"
                        : gatePillText === "Pending review"
                          ? "attempt-needs_review"
                          : gatePillText === "Needs revision" ||
                              gatePillText === "Rejected"
                            ? "attempt-failed"
                            : ""
                    }`}
                  >
                    {gatePillText}
                  </span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.summary}</p>
              </button>
            );
          })}
        </div>
        {pendingSwitchDomain ? (
          <div
            className="mt-4 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--ink)]"
            role="alertdialog"
            aria-label="Confirm switching assessment track"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle
                size={17}
                className="shrink-0 mt-0.5 text-[var(--warning)]"
                aria-hidden="true"
              />
              <span>
                Switch to{" "}
                <strong>{CALIBRATION_EXAMS[pendingSwitchDomain].shortTitle}</strong>?
                Your unsaved answers for <strong>{exam.shortTitle}</strong> will be
                cleared.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                className="button small"
                onClick={() => applyDomainSwitch(pendingSwitchDomain)}
              >
                Switch track
              </button>
              <button
                type="button"
                className="button small secondary"
                onClick={() => setPendingSwitchDomain(null)}
              >
                Stay here
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {/* Gate Panels or Exam Form */}
      {!hasPhoto ? null : proofRequiredForActive && !activeGate.allowed ? (
        <DomainProofPanel
          key={domain}
          domain={domain}
          initialProof={activeProof}
          onUpdated={handleProofUpdated}
        />
      ) : activeGate.reason === "profile_details_required" ? (
        <section className="panel grid gap-3" role="note">
          <div>
            <span className="eyebrow">Skill Track Prerequisite</span>
            <h2 className="mt-1">Complete your basic profile to start {exam.shortTitle}</h2>
            <p className="text-muted mt-1 m-0">
              Non-domain skill tracks require no admin wait — just add your{" "}
              <strong>{activeGate.missing?.join(", ")}</strong> on your profile
              to begin immediately.
            </p>
          </div>
          <div>
            <Link href="/careers/profile#profile-details" className="button small">
              Complete profile details
            </Link>
          </div>
        </section>
      ) : activeGate.reason === "cooldown" ? (
        <section className="panel grid gap-2" role="status">
          <span className="eyebrow">Performance-Gated Ladder · Retry Cooldown</span>
          <h2 className="mt-0.5">Retry window temporarily paused for {exam.shortTitle}</h2>
          <p className="text-muted m-0">
            {activeGate.message}{" "}
            {activeGate.retryAfterMs ? (
              <strong>
                Next attempt available{" "}
                {formatManilaDate(new Date(activeGate.retryAfterMs).toISOString())}{" "}
                (Manila time).
              </strong>
            ) : null}
          </p>
        </section>
      ) : (
        <form className="panel calibration-form" onSubmit={handleSubmit}>
          {/* Sticky Focused Exam Progress Dock */}
          <div className="calibration-progress-dock" role="region" aria-label="Assessment progress">
            <div className="calibration-progress-top">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <strong className="text-sm text-[var(--ink)]">
                  {exam.practiceCode} · {exam.shortTitle}
                </strong>
                <span className="calibration-meta-pill">
                  <ShieldCheck size={13} aria-hidden="true" />
                  {answeredCount}/{exam.questions.length} answered
                </span>
                <span
                  className={`status-badge text-xs ${
                    rationaleReady ? "shortlisted" : ""
                  }`}
                >
                  {rationaleReady
                    ? "Rationale ✓"
                    : `Rationale ${rationaleLength}/60`}
                </span>
              </div>
              <nav className="calibration-jump-list" aria-label="Jump to question">
                {exam.questions.map((q, idx) => {
                  const done = Boolean(answers[q.id]);
                  return (
                    <a
                      key={q.id}
                      href={`#q-${q.id}`}
                      className={`calibration-jump-pill${done ? " is-done" : ""}`}
                      aria-label={`Question ${idx + 1}${done ? " answered" : ""}`}
                    >
                      Q{idx + 1}
                    </a>
                  );
                })}
                <a
                  href="#rationale-section"
                  className={`calibration-jump-pill${rationaleReady ? " is-done" : ""}`}
                  aria-label={`Written rationale${rationaleReady ? " ready" : ""}`}
                >
                  R
                </a>
              </nav>
            </div>
            <div className="calibration-progress-track" aria-hidden="true">
              <div
                className="calibration-progress-fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {!proofRequiredForActive ? (
            <div className="rounded-xl border border-[var(--primary-border)] bg-[var(--primary-soft)] px-3.5 py-2.5 text-sm text-[var(--ink)]">
              <strong>Performance-Gated Skill Track:</strong> No pre-approval
              needed. Passing ≥ 80% unlocks <strong>Calibrated</strong> immediately;
              manual admin review unlocks <strong>Verified Specialist</strong>{" "}
              and <strong>Senior Adjudicator</strong> tiers (max 2 failed
              attempts per 7 days).
            </div>
          ) : activeProof?.status === "approved" ? (
            <div className="rounded-xl border border-[var(--success-border)] bg-[var(--success-bg)] px-3.5 py-2.5 text-sm text-[var(--ink)]">
              <strong>Domain proof approved</strong> ({activeProof.credentialTitle}).
              Passing this exam automatically marks your credential verified.
            </div>
          ) : null}
          <div className="calibration-section-head">
          <div>
            <span className="eyebrow">
              {proofRequiredForActive
                ? "Step 3 · Calibration Assessment"
                : "Step 2 · Calibration Assessment"}
            </span>
            <h2>{exam.title} Assessment</h2>
          </div>
          <span className="calibration-meta-pill">
            <Clock size={14} aria-hidden="true" /> ~{exam.estimatedMinutes} min
            · Pass ≥ {exam.passingScore}/100
          </span>
        </div>

        <div className="calibration-meta-fields">
          <div className="field">
            <label htmlFor="credentialType">
              Professional license or credential (optional)
            </label>
            <input
              id="credentialType"
              name="credentialType"
              list="credential-suggestions"
              value={credentialType}
              onChange={(e) => setCredentialType(e.target.value)}
              placeholder="e.g., PRC MD, PRC RN, Bar-Admitted Attorney, CPA, Multimodal QA Lead"
              maxLength={120}
            />
            <datalist id="credential-suggestions">
              {CREDENTIAL_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            <small className="field-help">
              Our team verifies credentials separately before marking you
              Pod-Ready.
            </small>
          </div>

          <div className="field">
            <label htmlFor="shiftAvailability">Preferred shift window</label>
            <select
              id="shiftAvailability"
              name="shiftAvailability"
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
            <small className="field-help">
              Manila Overnight aligns directly with US Pacific / Eastern AI lab
              ops.
            </small>
          </div>
        </div>

        <div className="calibration-questions">
          {exam.questions.map((question, idx) => {
            const isAnswered = Boolean(answers[question.id]);
            return (
              <fieldset
                key={question.id}
                id={`q-${question.id}`}
                data-answered={isAnswered ? "true" : undefined}
                className="calibration-question"
              >
                <legend className="calibration-question-legend">
                  <span className="calibration-q-num">Q{idx + 1}</span>
                  <span>{question.tag}</span>
                  {isAnswered ? (
                    <span className="calibration-q-done">
                      <Check size={12} strokeWidth={2.6} aria-hidden="true" />
                      Answered
                    </span>
                  ) : null}
                </legend>

                <div className="calibration-scenario">
                  {question.scenario.split("\n").map((line, lineIndex) => (
                    <p key={lineIndex}>{line}</p>
                  ))}
                </div>

                <p className="calibration-q-prompt">{question.prompt}</p>

                <div className="calibration-options">
                  {question.options.map((opt) => {
                    const checked = answers[question.id] === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`calibration-option ${checked ? "checked" : ""}`}
                      >
                        <input
                          type="radio"
                          name={question.id}
                          value={opt.id}
                          checked={checked}
                          onChange={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [question.id]: opt.id,
                            }))
                          }
                        />
                        <span className="calibration-option-letter">{opt.id}</span>
                        <span className="calibration-option-text">
                          {opt.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>

        <div id="rationale-section" className="calibration-rationale field scroll-mt-36">
          <label htmlFor="rationaleText">
            <Sparkles size={15} aria-hidden="true" /> Written Adjudication
            Rationale (Required)
          </label>
          <p className="calibration-rationale-prompt">{exam.rationalePrompt}</p>
          <textarea
            id="rationaleText"
            name="rationaleText"
            rows={5}
            value={rationaleText}
            onChange={(e) => setRationaleText(e.target.value)}
            placeholder={exam.rationalePlaceholder}
            maxLength={4000}
            required
          />
          <small className="field-help">
            {rationaleLength}/4,000 characters (minimum 60 characters). Reviewed
            by ACES domain leads for Verified Specialist &amp; Senior Adjudicator
            tiering.
          </small>
        </div>

        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}

        <div className="calibration-submit-row">
          <button className="button" type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <LoaderCircle size={16} className="animate-spin" />
                Grading calibration…
              </>
            ) : (
              <>
                <FileCheck2 size={16} aria-hidden="true" />
                Submit calibration exam
              </>
            )}
          </button>
          <small className="text-muted">
            Objective items are graded immediately on the server. Passing (≥ 80)
            promotes Applicants to Calibrated.
          </small>
        </div>
      </form>
      )}

      {/* Past Attempts (collapsed when exam is actively unlocked for focus) */}
      <section className="panel" aria-labelledby="past-attempts-heading">
        <details
          className="calibration-history-collapse"
          open={!examIsUnlocked}
        >
          <summary className="calibration-history-summary">
            <span className="flex flex-col gap-0.5">
              <span className="eyebrow">History</span>
              <span id="past-attempts-heading" className="text-lg font-bold text-[var(--ink)]">
                Past calibration attempts ({attempts.length})
              </span>
            </span>
            <span className="text-xs text-muted">Dates shown in Manila time</span>
          </summary>

          {attempts.length === 0 ? (
            <div className="empty-state mt-4">
              <h3>No calibration attempts yet</h3>
              <p>
                Select your primary domain above and submit your first calibration
                exam to join the ACES Specialist Bench.
              </p>
            </div>
          ) : (
            <div className="calibration-attempt-list mt-4">
              {attempts.map((attempt) => (
                <article key={attempt.id} className="calibration-attempt-card">
                  <div className="calibration-attempt-top">
                    <div>
                      <strong>{CALIBRATION_EXAMS[attempt.domain].title}</strong>
                      <span className="calibration-attempt-date">
                        {formatManilaDate(attempt.createdAt)}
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
                  <details className="calibration-attempt-details">
                    <summary>View submitted written rationale</summary>
                    <p>{attempt.rationaleText}</p>
                  </details>
                </article>
              ))}
            </div>
          )}
        </details>
      </section>
    </div>
  );
}
