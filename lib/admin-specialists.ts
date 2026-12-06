import { and, desc, eq, inArray, like, or } from "drizzle-orm";
import { db } from "./db";
import { calibrationAttempts, specialistProfiles, user } from "./db/schema";
import {
  CALIBRATION_DOMAINS,
  type CalibrationAttemptStatus,
  type CalibrationDomain,
  type QualityTier,
  type ShiftAvailability,
} from "./calibration-catalog";

export interface SpecialistBenchSummary {
  totalProfiles: number;
  totalCalibrated: number;
  calibratedOnly: number;
  verifiedSpecialists: number;
  seniorAdjudicators: number;
  podReadyTotal: number;
  podReadyManilaOvernight: number;
  podReadyByDomain: Record<CalibrationDomain, number>;
  pendingReviewAttempts: number;
}

export interface SpecialistAttemptView {
  id: string;
  applicantId: string;
  domain: CalibrationDomain;
  objectiveScore: number;
  maxScore: number;
  answersJson: string;
  rationaleText: string;
  status: CalibrationAttemptStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface SpecialistBenchRow {
  profileId: string;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  preferredWorkSetting: string;
  hasResume: boolean;
  resumeName: string | null;
  primaryDomain: CalibrationDomain;
  qualityTier: QualityTier;
  credentialType: string | null;
  credentialVerified: boolean;
  ndaSigned: boolean;
  shiftAvailability: ShiftAvailability;
  calibrationScore: number | null;
  iaaScore: number | null;
  podReady: boolean;
  reviewerNotes: string | null;
  updatedAt: string;
  attempts: SpecialistAttemptView[];
}

export interface SpecialistBenchFilters {
  q?: string;
  domain?: CalibrationDomain;
  qualityTier?: QualityTier;
  shiftAvailability?: ShiftAvailability;
  podReady?: boolean;
  limit?: number;
}

export async function getSpecialistBenchSummary(): Promise<SpecialistBenchSummary> {
  const [profiles, pendingAttempts] = await Promise.all([
    db()
      .select({
        primaryDomain: specialistProfiles.primaryDomain,
        qualityTier: specialistProfiles.qualityTier,
        shiftAvailability: specialistProfiles.shiftAvailability,
        podReady: specialistProfiles.podReady,
      })
      .from(specialistProfiles),
    db()
      .select({ id: calibrationAttempts.id })
      .from(calibrationAttempts)
      .where(inArray(calibrationAttempts.status, ["submitted", "needs_review"])),
  ]);

  const podReadyByDomain: Record<CalibrationDomain, number> = {
    medical_clinical: 0,
    legal_compliance: 0,
    vlm_multimodal: 0,
    speech_vla: 0,
  };

  let calibratedOnly = 0;
  let verifiedSpecialists = 0;
  let seniorAdjudicators = 0;
  let podReadyTotal = 0;
  let podReadyManilaOvernight = 0;

  for (const row of profiles) {
    if (row.qualityTier === "calibrated") calibratedOnly += 1;
    else if (row.qualityTier === "verified_specialist") verifiedSpecialists += 1;
    else if (row.qualityTier === "senior_adjudicator") seniorAdjudicators += 1;

    if (row.podReady) {
      podReadyTotal += 1;
      if (row.shiftAvailability === "manila_overnight") {
        podReadyManilaOvernight += 1;
      }
      if ((CALIBRATION_DOMAINS as readonly string[]).includes(row.primaryDomain)) {
        podReadyByDomain[row.primaryDomain as CalibrationDomain] += 1;
      }
    }
  }

  return {
    totalProfiles: profiles.length,
    totalCalibrated: calibratedOnly + verifiedSpecialists + seniorAdjudicators,
    calibratedOnly,
    verifiedSpecialists,
    seniorAdjudicators,
    podReadyTotal,
    podReadyManilaOvernight,
    podReadyByDomain,
    pendingReviewAttempts: pendingAttempts.length,
  };
}

export async function querySpecialistBench(
  filters: SpecialistBenchFilters = {},
): Promise<SpecialistBenchRow[]> {
  const q = (filters.q || "").slice(0, 120).trim();
  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 200);

  const where = and(
    filters.domain
      ? eq(specialistProfiles.primaryDomain, filters.domain)
      : undefined,
    filters.qualityTier
      ? eq(specialistProfiles.qualityTier, filters.qualityTier)
      : undefined,
    filters.shiftAvailability
      ? eq(specialistProfiles.shiftAvailability, filters.shiftAvailability)
      : undefined,
    filters.podReady !== undefined
      ? eq(specialistProfiles.podReady, filters.podReady)
      : undefined,
    q
      ? or(
          like(user.name, `%${q}%`),
          like(user.email, `%${q}%`),
          like(specialistProfiles.credentialType, `%${q}%`),
        )
      : undefined,
  );

  const joined = await db()
    .select({
      profileId: specialistProfiles.id,
      applicantId: specialistProfiles.applicantId,
      applicantName: user.name,
      applicantEmail: user.email,
      applicantPhone: user.phone,
      preferredWorkSetting: user.preferredWorkSetting,
      resumeUrl: user.resumeUrl,
      resumeName: user.resumeName,
      primaryDomain: specialistProfiles.primaryDomain,
      qualityTier: specialistProfiles.qualityTier,
      credentialType: specialistProfiles.credentialType,
      credentialVerified: specialistProfiles.credentialVerified,
      ndaSigned: specialistProfiles.ndaSigned,
      shiftAvailability: specialistProfiles.shiftAvailability,
      calibrationScore: specialistProfiles.calibrationScore,
      iaaScore: specialistProfiles.iaaScore,
      podReady: specialistProfiles.podReady,
      reviewerNotes: specialistProfiles.reviewerNotes,
      updatedAt: specialistProfiles.updatedAt,
    })
    .from(specialistProfiles)
    .innerJoin(user, eq(specialistProfiles.applicantId, user.id))
    .where(where)
    .orderBy(desc(specialistProfiles.podReady), desc(specialistProfiles.updatedAt))
    .limit(limit);

  if (!joined.length) return [];

  const applicantIds = joined.map((r) => r.applicantId);
  const attempts = await db()
    .select()
    .from(calibrationAttempts)
    .where(inArray(calibrationAttempts.applicantId, applicantIds))
    .orderBy(desc(calibrationAttempts.createdAt));

  const attemptsByApplicant = new Map<string, SpecialistAttemptView[]>();
  for (const attempt of attempts) {
    const list = attemptsByApplicant.get(attempt.applicantId) ?? [];
    list.push({
      id: attempt.id,
      applicantId: attempt.applicantId,
      domain: attempt.domain,
      objectiveScore: attempt.objectiveScore,
      maxScore: attempt.maxScore,
      answersJson: attempt.answersJson,
      rationaleText: attempt.rationaleText,
      status: attempt.status,
      reviewedBy: attempt.reviewedBy,
      reviewedAt: attempt.reviewedAt ? attempt.reviewedAt.toISOString() : null,
      createdAt: attempt.createdAt.toISOString(),
    });
    attemptsByApplicant.set(attempt.applicantId, list);
  }

  return joined.map((row) => ({
    profileId: row.profileId,
    applicantId: row.applicantId,
    applicantName: row.applicantName,
    applicantEmail: row.applicantEmail,
    applicantPhone: row.applicantPhone,
    preferredWorkSetting: row.preferredWorkSetting,
    hasResume: Boolean(row.resumeUrl),
    resumeName: row.resumeName,
    primaryDomain: row.primaryDomain,
    qualityTier: row.qualityTier,
    credentialType: row.credentialType,
    credentialVerified: row.credentialVerified,
    ndaSigned: row.ndaSigned,
    shiftAvailability: row.shiftAvailability,
    calibrationScore: row.calibrationScore,
    iaaScore: row.iaaScore,
    podReady: row.podReady,
    reviewerNotes: row.reviewerNotes,
    updatedAt: row.updatedAt.toISOString(),
    attempts: attemptsByApplicant.get(row.applicantId) ?? [],
  }));
}

export async function getSpecialistDetail(
  applicantId: string,
): Promise<SpecialistBenchRow | null> {
  const [row] = await db()
    .select({
      profileId: specialistProfiles.id,
      applicantId: specialistProfiles.applicantId,
      applicantName: user.name,
      applicantEmail: user.email,
      applicantPhone: user.phone,
      preferredWorkSetting: user.preferredWorkSetting,
      resumeUrl: user.resumeUrl,
      resumeName: user.resumeName,
      primaryDomain: specialistProfiles.primaryDomain,
      qualityTier: specialistProfiles.qualityTier,
      credentialType: specialistProfiles.credentialType,
      credentialVerified: specialistProfiles.credentialVerified,
      ndaSigned: specialistProfiles.ndaSigned,
      shiftAvailability: specialistProfiles.shiftAvailability,
      calibrationScore: specialistProfiles.calibrationScore,
      iaaScore: specialistProfiles.iaaScore,
      podReady: specialistProfiles.podReady,
      reviewerNotes: specialistProfiles.reviewerNotes,
      updatedAt: specialistProfiles.updatedAt,
    })
    .from(specialistProfiles)
    .innerJoin(user, eq(specialistProfiles.applicantId, user.id))
    .where(eq(specialistProfiles.applicantId, applicantId))
    .limit(1);

  if (!row) return null;

  const attempts = await db()
    .select()
    .from(calibrationAttempts)
    .where(eq(calibrationAttempts.applicantId, applicantId))
    .orderBy(desc(calibrationAttempts.createdAt));

  return {
    profileId: row.profileId,
    applicantId: row.applicantId,
    applicantName: row.applicantName,
    applicantEmail: row.applicantEmail,
    applicantPhone: row.applicantPhone,
    preferredWorkSetting: row.preferredWorkSetting,
    hasResume: Boolean(row.resumeUrl),
    resumeName: row.resumeName,
    primaryDomain: row.primaryDomain,
    qualityTier: row.qualityTier,
    credentialType: row.credentialType,
    credentialVerified: row.credentialVerified,
    ndaSigned: row.ndaSigned,
    shiftAvailability: row.shiftAvailability,
    calibrationScore: row.calibrationScore,
    iaaScore: row.iaaScore,
    podReady: row.podReady,
    reviewerNotes: row.reviewerNotes,
    updatedAt: row.updatedAt.toISOString(),
    attempts: attempts.map((attempt) => ({
      id: attempt.id,
      applicantId: attempt.applicantId,
      domain: attempt.domain,
      objectiveScore: attempt.objectiveScore,
      maxScore: attempt.maxScore,
      answersJson: attempt.answersJson,
      rationaleText: attempt.rationaleText,
      status: attempt.status,
      reviewedBy: attempt.reviewedBy,
      reviewedAt: attempt.reviewedAt ? attempt.reviewedAt.toISOString() : null,
      createdAt: attempt.createdAt.toISOString(),
    })),
  };
}
