import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  calibrationAttempts,
  specialistProfiles,
  user,
} from "@/lib/db/schema";
import { CALIBRATION_EXAMS } from "@/lib/calibration-catalog";
import {
  calibrationSubmissionSchema,
  gradeCalibrationSubmission,
  resolveTierAfterCalibration,
} from "@/lib/calibration-grading";
import { allowCalibrationSubmit } from "@/lib/limits";
import { fail, sameOrigin, serviceError } from "@/lib/http";

function toApplicantProfile(
  profile: typeof specialistProfiles.$inferSelect | undefined,
) {
  if (!profile) return null;
  return {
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
  };
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const [account, profile, attempts] = await Promise.all([
      db().query.user.findFirst({ where: eq(user.id, session.user.id) }),
      db().query.specialistProfiles.findFirst({
        where: eq(specialistProfiles.applicantId, session.user.id),
      }),
      db()
        .select()
        .from(calibrationAttempts)
        .where(eq(calibrationAttempts.applicantId, session.user.id))
        .orderBy(desc(calibrationAttempts.createdAt))
        .limit(25),
    ]);

    if (!account || account.banned) {
      return fail("Account access is unavailable.", 403);
    }

    return Response.json({
      profile: toApplicantProfile(profile),
      attempts: attempts.map((a) => ({
        id: a.id,
        domain: a.domain,
        objectiveScore: a.objectiveScore,
        maxScore: a.maxScore,
        rationaleText: a.rationaleText,
        status: a.status,
        reviewedAt: a.reviewedAt ? a.reviewedAt.toISOString() : null,
        createdAt: a.createdAt.toISOString(),
      })),
      exams: CALIBRATION_EXAMS,
    });
  } catch (error) {
    return serviceError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const account = await db().query.user.findFirst({
      where: eq(user.id, session.user.id),
    });
    if (!account || account.banned) {
      return fail("Account access is unavailable.", 403);
    }

    const allowed = await allowCalibrationSubmit(account.id);
    if (!allowed) {
      return fail(
        "Too many calibration submissions right now. Please try again later.",
        429,
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = calibrationSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    let graded;
    try {
      graded = gradeCalibrationSubmission(
        parsed.data.domain,
        parsed.data.answers,
      );
    } catch (err) {
      return fail(
        err instanceof Error ? err.message : "Complete all exam questions.",
        400,
      );
    }

    const now = new Date();
    const credentialValue = parsed.data.credentialType
      ? parsed.data.credentialType.trim() || null
      : null;

    const outcome = await db().transaction(async (tx) => {
      const existing = await tx.query.specialistProfiles.findFirst({
        where: eq(specialistProfiles.applicantId, account.id),
      });

      const { nextTier, promoted } = resolveTierAfterCalibration(
        existing?.qualityTier,
        graded.status,
      );

      const attemptId = crypto.randomUUID();
      const [attempt] = await tx
        .insert(calibrationAttempts)
        .values({
          id: attemptId,
          applicantId: account.id,
          domain: parsed.data.domain,
          objectiveScore: graded.objectiveScore,
          maxScore: graded.maxScore,
          answersJson: JSON.stringify(graded.normalizedAnswers),
          rationaleText: parsed.data.rationaleText,
          status: graded.status,
          createdAt: now,
        })
        .returning();

      let savedProfile: typeof specialistProfiles.$inferSelect;
      if (existing) {
        const nextCalibrationScore =
          existing.primaryDomain === parsed.data.domain &&
          existing.calibrationScore != null
            ? Math.max(existing.calibrationScore, graded.objectiveScore)
            : graded.objectiveScore;

        const [updated] = await tx
          .update(specialistProfiles)
          .set({
            primaryDomain: parsed.data.domain,
            qualityTier: nextTier,
            credentialType:
              credentialValue !== null
                ? credentialValue
                : existing.credentialType,
            shiftAvailability: parsed.data.shiftAvailability,
            calibrationScore: nextCalibrationScore,
            updatedAt: now,
          })
          .where(eq(specialistProfiles.applicantId, account.id))
          .returning();
        savedProfile = updated;
      } else {
        const [inserted] = await tx
          .insert(specialistProfiles)
          .values({
            id: crypto.randomUUID(),
            applicantId: account.id,
            primaryDomain: parsed.data.domain,
            qualityTier: nextTier,
            credentialType: credentialValue,
            credentialVerified: false,
            ndaSigned: false,
            shiftAvailability: parsed.data.shiftAvailability,
            calibrationScore: graded.objectiveScore,
            iaaScore: null,
            podReady: false,
            reviewerNotes: null,
            updatedAt: now,
          })
          .returning();
        savedProfile = inserted;
      }

      return { attempt, savedProfile, promoted, nextTier };
    });

    return Response.json(
      {
        attempt: {
          id: outcome.attempt.id,
          domain: outcome.attempt.domain,
          objectiveScore: outcome.attempt.objectiveScore,
          maxScore: outcome.attempt.maxScore,
          rationaleText: outcome.attempt.rationaleText,
          status: outcome.attempt.status,
          reviewedAt: null,
          createdAt: outcome.attempt.createdAt.toISOString(),
        },
        profile: toApplicantProfile(outcome.savedProfile),
        summary: {
          correctCount: graded.correctCount,
          totalQuestions: graded.totalQuestions,
          objectiveScore: graded.objectiveScore,
          maxScore: graded.maxScore,
          status: graded.status,
          qualityTier: outcome.nextTier,
          promoted: outcome.promoted,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return serviceError(error);
  }
}
