import { desc, eq } from "drizzle-orm";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import { calibrationAttempts, specialistProfiles } from "@/lib/db/schema";
import {
  CALIBRATION_EXAMS,isCalibrationDomain,
  QUALITY_TIER_LABELS,
  SHIFT_LABELS,
} from "@/lib/calibration-catalog";
import { CalibrationWorkspace } from "@/components/calibration-workspace";
import { SetupNotice } from "@/components/setup-notice";

export const metadata = { title: "Specialist Calibration" };

export default async function Page({searchParams}:{searchParams:Promise<{domain?:string}>}) {
  const domain=(await searchParams).domain;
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
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">ACES Specialist Quality Bench</span>
          <h1>Domain Calibration</h1>
          <p>
            Complete a 2026 domain calibration assessment to earn{" "}
            <strong>Calibrated</strong> status and unlock specialist pod
            consideration across Medical, Legal, VLM/Finance, and Speech/VLA
            practices.
          </p>
        </div>
        {initialProfile && (
          <div className="calibration-status-pill">
            <span className={`status-badge tier-${initialProfile.qualityTier}`}>
              {QUALITY_TIER_LABELS[initialProfile.qualityTier]}
            </span>
            <small>
              {CALIBRATION_EXAMS[initialProfile.primaryDomain].shortTitle} ·{" "}
              {SHIFT_LABELS[initialProfile.shiftAvailability]}
            </small>
          </div>
        )}
      </div>

      <CalibrationWorkspace
        requestedDomain={domain&&isCalibrationDomain(domain)?domain:undefined}
        initialProfile={initialProfile}
        initialAttempts={initialAttempts}
      />
    </>
  );
}
