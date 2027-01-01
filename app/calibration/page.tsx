import { desc, eq } from "drizzle-orm";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  calibrationAttempts,
  domainExpertProofFiles,
  domainExpertProofs,
  specialistProfiles,
  user,
} from "@/lib/db/schema";
import {
  CALIBRATION_EXAMS,
  QUALITY_TIER_LABELS,
  SHIFT_LABELS,
  isCalibrationDomain,
} from "@/lib/calibration-catalog";
import { parseStringListJson } from "@/lib/consent";
import {
  hasBasicSkillProfile,
  hasProfilePhoto,
  type ApplicantDomainProofDTO,
} from "@/lib/assessment-gates";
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

  const [account, profile, attempts] = await Promise.all([
    db().query.user.findFirst({
      where: eq(user.id, applicant.id),
      columns: {
        name: true,
        image: true,
        timeZone: true,
        skillsJson: true,
        languagesJson: true,
      },
    }),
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

  let domainProofs: ApplicantDomainProofDTO[] = [];
  try {
    const [proofRows, fileRows] = await Promise.all([
      db()
        .select()
        .from(domainExpertProofs)
        .where(eq(domainExpertProofs.applicantId, applicant.id))
        .orderBy(desc(domainExpertProofs.updatedAt)),
      db()
        .select()
        .from(domainExpertProofFiles)
        .where(eq(domainExpertProofFiles.applicantId, applicant.id))
        .orderBy(desc(domainExpertProofFiles.createdAt)),
    ]);
    domainProofs = proofRows.map((p) => ({
      id: p.id,
      domain: p.domain,
      credentialTitle: p.credentialTitle,
      proofSummary: p.proofSummary,
      supportingUrl: p.supportingUrl,
      status: p.status,
      reviewerNotes: p.reviewerNotes,
      reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      files: fileRows
        .filter((f) => f.proofId === p.id)
        .map((f) => ({
          id: f.id,
          proofId: f.proofId,
          fileName: f.fileName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          createdAt: f.createdAt.toISOString(),
        })),
    }));
  } catch {
    // domain_expert_proofs table unavailable before migration 0020
  }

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

  const basicProfile = hasBasicSkillProfile({
    name: account?.name ?? applicant.name,
    timeZone: account?.timeZone ?? "",
    skills: account ? parseStringListJson(account.skillsJson) : [],
    languages: account ? parseStringListJson(account.languagesJson) : [],
  });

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
            Upload your profile photo first to unlock{" "}
            <strong>Domain Calibration</strong> assessments.{" "}
            <strong>Medical &amp; Legal</strong> exams require manual
            admin-approved domain proof, while{" "}
            <strong>VLM &amp; Speech/VLA</strong> follow our performance-gated
            skill ladder (Calibrated on passing ≥ 80%).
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

      {/* Plain <a> required so route-specific microphone Permissions-Policy applies. */}
      <a className="button secondary mb-5" href="/careers/languages?tab=assess">
        Language assessments and results →
      </a>
      <CalibrationWorkspace
        requestedDomain={selectedDomain}
        returnPath={returnPath}
        applicantName={account?.name ?? applicant.name}
        initialHasProfilePhoto={hasProfilePhoto(account?.image)}
        basicProfile={basicProfile}
        initialDomainProofs={domainProofs}
        initialProfile={initialProfile}
        initialAttempts={initialAttempts}
      />
    </>
  );
}
