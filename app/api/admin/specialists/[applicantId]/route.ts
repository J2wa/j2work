import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { getSpecialistDetail } from "@/lib/admin-specialists";
import { adminSpecialistUpdateSchema } from "@/lib/calibration-grading";
import { db } from "@/lib/db";
import { calibrationAttempts, specialistProfiles } from "@/lib/db/schema";
import { fail, sameOrigin, serviceError } from "@/lib/http";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ applicantId: string }> },
) {
  try {
    const access = await adminAccess();
    if (access.error) return access.error;

    const { applicantId } = await params;
    const specialist = await getSpecialistDetail(applicantId);
    if (!specialist) return fail("Specialist profile not found.", 404);
    return Response.json({ specialist });
  } catch (error) {
    return serviceError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ applicantId: string }> },
) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const access = await adminAccess();
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const parsed = adminSpecialistUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    const { applicantId } = await params;
    const { attemptUpdate, ...profileUpdates } = parsed.data;
    const now = new Date();

    const result = await db().transaction(async (tx) => {
      const existing = await tx.query.specialistProfiles.findFirst({
        where: eq(specialistProfiles.applicantId, applicantId),
      });
      if (!existing) return { notFound: "profile" as const };

      const updateFields: Partial<typeof specialistProfiles.$inferInsert> = {
        updatedAt: now,
      };
      if (profileUpdates.primaryDomain !== undefined) {
        updateFields.primaryDomain = profileUpdates.primaryDomain;
      }
      if (profileUpdates.qualityTier !== undefined) {
        updateFields.qualityTier = profileUpdates.qualityTier;
      }
      if (profileUpdates.credentialType !== undefined) {
        updateFields.credentialType =
          profileUpdates.credentialType && profileUpdates.credentialType.trim()
            ? profileUpdates.credentialType.trim()
            : null;
      }
      if (profileUpdates.credentialVerified !== undefined) {
        updateFields.credentialVerified = profileUpdates.credentialVerified;
      }
      if (profileUpdates.ndaSigned !== undefined) {
        updateFields.ndaSigned = profileUpdates.ndaSigned;
      }
      if (profileUpdates.shiftAvailability !== undefined) {
        updateFields.shiftAvailability = profileUpdates.shiftAvailability;
      }
      if (profileUpdates.iaaScore !== undefined) {
        updateFields.iaaScore = profileUpdates.iaaScore;
      }
      if (profileUpdates.podReady !== undefined) {
        updateFields.podReady = profileUpdates.podReady;
      }
      if (profileUpdates.reviewerNotes !== undefined) {
        updateFields.reviewerNotes =
          profileUpdates.reviewerNotes && profileUpdates.reviewerNotes.trim()
            ? profileUpdates.reviewerNotes.trim()
            : null;
      }

      await tx
        .update(specialistProfiles)
        .set(updateFields)
        .where(eq(specialistProfiles.applicantId, applicantId));

      let updatedAttempt: { id: string; status: string } | null = null;
      if (attemptUpdate) {
        const [attemptRow] = await tx
          .update(calibrationAttempts)
          .set({
            status: attemptUpdate.status,
            reviewedBy: access.user!.id,
            reviewedAt: now,
          })
          .where(
            and(
              eq(calibrationAttempts.id, attemptUpdate.attemptId),
              eq(calibrationAttempts.applicantId, applicantId),
            ),
          )
          .returning({
            id: calibrationAttempts.id,
            status: calibrationAttempts.status,
          });
        if (!attemptRow) return { notFound: "attempt" as const };
        updatedAttempt = attemptRow;
      }

      return { notFound: null, updatedAttempt };
    });

    if (result.notFound === "profile") {
      return fail("Specialist profile not found.", 404);
    }
    if (result.notFound === "attempt") {
      return fail("Calibration attempt not found for this specialist.", 404);
    }

    const specialist = await getSpecialistDetail(applicantId);
    return Response.json({
      specialist,
      updatedAttempt: result.updatedAttempt,
    });
  } catch (error) {
    return serviceError(error);
  }
}
