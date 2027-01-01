import { desc, eq } from "drizzle-orm";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import { calibrationAttempts, specialistProfiles } from "@/lib/db/schema";
import {
  CALIBRATION_EXAMS,isCalibrationDomain,
  QUALITY_TIER_LABELS,
  SHIFT_LABELS,
} from "@/lib/calibration-catalog";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { safeReturnPath } from "@/lib/return-path";
import { CalibrationWorkspace } from "@/components/calibration-workspace";
import { SetupNotice } from "@/components/setup-notice";
import { VerificationBadge } from "@/components/verification-badge";
import {
  mapCalibrationDomainToBadgeId,
  qualityTierToBadgeTier,
} from "@/lib/verification-badges";

export const metadata = { title: "Assessments" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ domain?: string; next?: string | string[] }>;
}) {
  const params = await searchParams;
  const domain = params.domain;
  const returnPath = safeReturnPath(params.next);
  const selectedDomain =
    domain && isCalibrationDomain(domain) ? domain : undefined;
  if (!process.env.TURSO_DATABASE_URL) return <SetupNotice />;
  const applicant = await requireApplicant(false);

  const [profile, attempts] = await Promise.all([
    db().query.specialistProfiles.findFirst({
      where: eq(specialistProfiles.applicantId, applicant.id),
    }),
    db()
      .select()
      .from(calibrationAttempts)
      .where(eq(calibrationAttempts.applicantId, applicant.id))
      .orderBy(desc(calibrationAttempts.createdAt))
      .limit(25),
  ]);

  const initialProfile = profile
    ? {
        id: profile.id,
        primaryDomain: profile.primaryDomain,
        qualityTier: profile.qualityTier,
        credentialType: profile.credentialType,
        credentialVerified: profile.credentialVerified,
        ndaSigned: profile.ndaSigned,
        shiftAvailability: profile.shiftAvailability,
        calibrationScore: profile.calibrationScore,
        iaaScore: profile.iaaScore,
        podReady: profile.podReady,
        updatedAt: profile.updatedAt.toISOString(),
      }
    : null;

  const initialAttempts = attempts.map((a) => ({
    id: a.id,
    domain: a.domain,
    objectiveScore: a.objectiveScore,
    maxScore: a.maxScore,
    rationaleText: a.rationaleText,
    status: a.status,
    reviewedAt: a.reviewedAt ? a.reviewedAt.toISOString() : null,
    createdAt: a.createdAt.toISOString(),
  }));

  return (
    <>
      {returnPath ? (
        <div className="panel calibration-return-banner mb-5" role="note">
          <div>
            <strong>Required for your application</strong>
            <p className="text-sm text-muted">
              Complete the{" "}
              {selectedDomain
                ? CALIBRATION_EXAMS[selectedDomain].shortTitle
                : "required"}{" "}
              assessment track, then return to finish applying.
            </p>
          </div>
          <Link href={returnPath} className="button secondary small">
            <ArrowLeft size={15} aria-hidden="true" /> Return to application
          </Link>
        </div>
      ) : null}

      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Applicant portal</span>
          <h1>Assessments</h1>
          <p>
            Complete a <strong>Domain Calibration</strong> assessment to earn{" "}
            <strong>Calibrated</strong> status and unlock specialist pod
            consideration across Medical, Legal, VLM/Finance, and Speech/VLA
            practices.
          </p>
        </div>
        {initialProfile && (
          <div className="flex items-center gap-3">
            <VerificationBadge
              variant="token"
              kind="domain"
              id={mapCalibrationDomainToBadgeId(initialProfile.primaryDomain)}
              tier={qualityTierToBadgeTier(initialProfile.qualityTier)}
              size={54}
            />
            <div className="calibration-status-pill">
              <span className={`status-badge tier-${initialProfile.qualityTier}`}>
                {QUALITY_TIER_LABELS[initialProfile.qualityTier]}
              </span>
              <small>
                {CALIBRATION_EXAMS[initialProfile.primaryDomain].shortTitle} ·{" "}
                {SHIFT_LABELS[initialProfile.shiftAvailability]}
              </small>
            </div>
          </div>
        )}
      </div>

      <a className="button secondary mb-5" href="/careers/languages?tab=assess">Language assessments and results →</a>
      <CalibrationWorkspace
        requestedDomain={selectedDomain}
        returnPath={returnPath}
        initialProfile={initialProfile}
        initialAttempts={initialAttempts}
      />
    </>
  );
}
