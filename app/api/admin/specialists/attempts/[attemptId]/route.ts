import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { adminAttemptStatusSchema } from "@/lib/calibration-grading";
import { db } from "@/lib/db";
import { calibrationAttempts } from "@/lib/db/schema";
import { fail, sameOrigin, serviceError } from "@/lib/http";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const access = await adminAccess();
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const parsed = adminAttemptStatusSchema.safeParse(body);
    if (!parsed.success) {
      return fail("Choose a valid calibration attempt status.", 400);
    }

    const { attemptId } = await params;
    const now = new Date();
    const [row] = await db()
      .update(calibrationAttempts)
      .set({
        status: parsed.data.status,
        reviewedBy: access.user!.id,
        reviewedAt: now,
      })
      .where(eq(calibrationAttempts.id, attemptId))
      .returning({
        id: calibrationAttempts.id,
        status: calibrationAttempts.status,
        reviewedBy: calibrationAttempts.reviewedBy,
        reviewedAt: calibrationAttempts.reviewedAt,
      });

    if (!row) return fail("Calibration attempt not found.", 404);

    return Response.json({
      attempt: {
        id: row.id,
        status: row.status,
        reviewedBy: row.reviewedBy,
        reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
      },
    });
  } catch (error) {
    return serviceError(error);
  }
}
