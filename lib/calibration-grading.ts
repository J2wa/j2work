import { z } from "zod";
import {
  CALIBRATION_ATTEMPT_STATUSES,
  CALIBRATION_DOMAINS,
  CALIBRATION_EXAMS,
  QUALITY_TIERS,
  QUALITY_TIER_RANK,
  SHIFT_AVAILABILITIES,
  type CalibrationAttemptStatus,
  type CalibrationDomain,
  type QualityTier,
} from "./calibration-catalog";

const ANSWER_KEYS: Record<CalibrationDomain, Record<string, "A" | "B" | "C" | "D">> = {
  medical_clinical: {
    med_q1: "B",
    med_q2: "A",
    med_q3: "B",
    med_q4: "A",
    med_q5: "C",
  },
  legal_compliance: {
    leg_q1: "B",
    leg_q2: "A",
    leg_q3: "B",
    leg_q4: "C",
    leg_q5: "A",
  },
  vlm_multimodal: {
    vlm_q1: "B",
    vlm_q2: "C",
    vlm_q3: "B",
    vlm_q4: "A",
    vlm_q5: "B",
  },
  speech_vla: {
    vla_q1: "C",
    vla_q2: "B",
    vla_q3: "A",
    vla_q4: "B",
    vla_q5: "C",
  },
};

export const MAX_CALIBRATION_SCORE = 100;
export const CALIBRATION_PASS_SCORE = 80;
export const CALIBRATION_REVIEW_SCORE = 60;

export const calibrationSubmissionSchema = z
  .object({
    domain: z.enum(CALIBRATION_DOMAINS, {
      error: "Select a valid calibration domain.",
    }),
    credentialType: z
      .string()
      .trim()
      .max(120, "Keep credential details under 120 characters.")
      .nullable()
      .optional(),
    shiftAvailability: z
      .enum(SHIFT_AVAILABILITIES, {
        error: "Select a valid shift availability.",
      })
      .default("manila_overnight"),
    answers: z.record(z.string().min(1).max(32), z.enum(["A", "B", "C", "D"])),
    rationaleText: z
      .string()
      .trim()
      .min(
        60,
        "Write a clear adjudication rationale (at least 60 characters).",
      )
      .max(4000, "Keep your written rationale under 4,000 characters."),
  })
  .strict();

export const adminSpecialistUpdateSchema = z
  .object({
    primaryDomain: z.enum(CALIBRATION_DOMAINS).optional(),
    qualityTier: z.enum(QUALITY_TIERS).optional(),
    credentialType: z.string().trim().max(120).nullable().optional(),
    credentialVerified: z.boolean().optional(),
    ndaSigned: z.boolean().optional(),
    shiftAvailability: z.enum(SHIFT_AVAILABILITIES).optional(),
    iaaScore: z.number().int().min(0).max(100).nullable().optional(),
    podReady: z.boolean().optional(),
    reviewerNotes: z.string().trim().max(4000).nullable().optional(),
    attemptUpdate: z
      .object({
        attemptId: z.string().min(1).max(100),
        status: z.enum(CALIBRATION_ATTEMPT_STATUSES),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const adminAttemptStatusSchema = z
  .object({
    status: z.enum(CALIBRATION_ATTEMPT_STATUSES),
  })
  .strict();

export interface GradedCalibrationResult {
  objectiveScore: number;
  maxScore: number;
  correctCount: number;
  totalQuestions: number;
  status: CalibrationAttemptStatus;
  normalizedAnswers: Record<string, "A" | "B" | "C" | "D">;
}

export function gradeCalibrationSubmission(
  domain: CalibrationDomain,
  answers: Record<string, string>,
): GradedCalibrationResult {
  const exam = CALIBRATION_EXAMS[domain];
  const answerKey = ANSWER_KEYS[domain];
  const totalQuestions = exam.questions.length;
  const normalizedAnswers: Record<string, "A" | "B" | "C" | "D"> = {};

  let correctCount = 0;
  for (const question of exam.questions) {
    const submitted = answers[question.id];
    if (
      submitted !== "A" &&
      submitted !== "B" &&
      submitted !== "C" &&
      submitted !== "D"
    ) {
      throw new Error(`Answer all questions before submitting (${question.tag}).`);
    }
    normalizedAnswers[question.id] = submitted;
    if (answerKey[question.id] === submitted) {
      correctCount += 1;
    }
  }

  const objectiveScore = Math.round(
    (correctCount / totalQuestions) * MAX_CALIBRATION_SCORE,
  );

  let status: CalibrationAttemptStatus;
  if (objectiveScore >= CALIBRATION_PASS_SCORE) {
    status = "passed";
  } else if (objectiveScore >= CALIBRATION_REVIEW_SCORE) {
    status = "needs_review";
  } else {
    status = "failed";
  }

  return {
    objectiveScore,
    maxScore: MAX_CALIBRATION_SCORE,
    correctCount,
    totalQuestions,
    status,
    normalizedAnswers,
  };
}

/**
 * Auto-promotes an applicant from `applicant` -> `calibrated` upon passing
 * calibration, without ever downgrading a higher tier (`verified_specialist`,
 * `senior_adjudicator`) or allowing direct self-promotion beyond `calibrated`.
 */
export function resolveTierAfterCalibration(
  currentTier: QualityTier | null | undefined,
  attemptStatus: CalibrationAttemptStatus,
): { nextTier: QualityTier; promoted: boolean } {
  const baseTier: QualityTier = currentTier ?? "applicant";
  if (
    attemptStatus === "passed" &&
    QUALITY_TIER_RANK[baseTier] < QUALITY_TIER_RANK.calibrated
  ) {
    return { nextTier: "calibrated", promoted: true };
  }
  return { nextTier: baseTier, promoted: false };
}

export function getAnswerKeyForTesting(domain: CalibrationDomain) {
  return { ...ANSWER_KEYS[domain] };
}
