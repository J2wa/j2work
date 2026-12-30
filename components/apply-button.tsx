"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { CalibrationDomain } from "@/lib/calibration-catalog";
import { resolveApplicationAction } from "@/lib/application-action";
import type { MaterialCondition } from "@/lib/role-metadata";
import { ApplicationReviewModal } from "./application-review-modal";
import type { ApplicationReceiptData } from "./application-receipt";

export function ApplyButton({
  adaptive = false,
  isSupplier = false,
  jobId,
  title,
  applied,
  applicationId,
  signedIn,
  resumeRequired = true,
  resumeReady,
  resumeName = "Your saved résumé",
  userId,
  intakeVersion,
  cardRevision,
  assessmentTrack,
  assessmentPassed = false,
  paySummary,
  opportunityLabel,
  materialConditions = [],
  surface = "card",
}: {
  adaptive?: boolean;
  isSupplier?: boolean;
  jobId: string;
  title: string;
  applied: boolean;
  applicationId?: string | null;
  signedIn: boolean;
  resumeRequired?: boolean;
  resumeReady: boolean;
  resumeName?: string;
  userId?: string | null;
  intakeVersion?: string;
  cardRevision?: string;
  assessmentTrack?: CalibrationDomain | "" | null;
  assessmentPassed?: boolean;
  paySummary?: string | null;
  opportunityLabel?: string;
  materialConditions?: MaterialCondition[];
  surface?: "card" | "detail";
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] =
    useState<ApplicationReceiptData | null>(null);
  const [hasDraft, setHasDraft] = useState(false);

  useEffect(() => {
    if (!adaptive || !signedIn || !userId || !intakeVersion) return;
    const key = `aces-intake:${userId}:${jobId}`;
    const timer = window.setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(key);
        if (!raw) {
          setHasDraft(false);
          return;
        }
        const saved = JSON.parse(raw);
        const valid = Boolean(
          saved &&
            saved.version === intakeVersion &&
            (!cardRevision || saved.revision === cardRevision) &&
            saved.until > Date.now(),
        );
        setHasDraft(valid);
      } catch {
        setHasDraft(false);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [adaptive, signedIn, userId, jobId, intakeVersion, cardRevision]);

  const isApplied = applied || Boolean(submittedReceipt);
  const effectiveAppId = submittedReceipt?.id || applicationId || null;

  const action = resolveApplicationAction({
    jobId,
    title,
    adaptive,
    isSupplier,
    applied: isApplied,
    applicationId: effectiveAppId,
    signedIn,
    resumeRequired,
    resumeReady,
    hasDraft,
    assessmentTrack,
    assessmentPassed,
    surface,
  });

  if (action.actionType === "link" && action.href) {
    const className =
      action.state === "submitted"
        ? "button secondary small"
        : action.state === "assessment_required" ||
            action.state === "draft_available"
          ? "button small"
          : "button small";
    return (
      <Link
        className={className}
        href={action.href}
        aria-label={action.accessibleLabel}
      >
        {action.label}
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        className="button small"
        onClick={() => setModalOpen(true)}
        aria-label={action.accessibleLabel}
      >
        {action.label}
      </button>
      {modalOpen && (
        <ApplicationReviewModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          jobId={jobId}
          title={title}
          opportunityLabel={opportunityLabel}
          paySummary={paySummary}
          resumeName={resumeName}
          materialConditions={materialConditions}
          onSubmitted={(receipt) => setSubmittedReceipt(receipt)}
        />
      )}
    </>
  );
}
