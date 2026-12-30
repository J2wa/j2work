import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { db } from "@/lib/db";
import { applications } from "@/lib/db/schema";
import { statusLabels, statusSchema } from "@/lib/validation";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { recordApplicationActivity } from "@/lib/application-activity";
import { recordFunnelEvent } from "@/lib/analytics";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const access = await adminAccess();
    if (access.error) return access.error;
    const parsed = statusSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Choose a valid application status.");
    const { id } = await params;
    const [previous] = await db()
      .select({
        id: applications.id,
        status: applications.status,
        submittedAt: applications.submittedAt,
        submittedAnswers: applications.submittedAnswers,
        jobId: applications.jobId,
      })
      .from(applications)
      .where(eq(applications.id, id))
      .limit(1);
    if (!previous) return fail("Application not found.", 404);
    const [row] = await db()
      .update(applications)
      .set(parsed.data)
      .where(eq(applications.id, id))
      .returning({ id: applications.id });
    if (!row) return fail("Application not found.", 404);
    if (previous.status !== parsed.data.status) {
      await recordApplicationActivity({
        applicationId: id,
        eventType: "status_changed",
        label: `Status updated to ${statusLabels[parsed.data.status]}`,
        actorRole: "recruiter",
      });
      if (previous.status === "submitted") {
        await recordFunnelEvent({
          eventName: "first_recruiter_review",
          deviceClass: "unknown",
          flowType: previous.submittedAnswers ? "project" : "standard",
          durationMs: Math.max(0, Date.now() - previous.submittedAt.getTime()),
          jobId: previous.jobId,
        });
      }
    }
    return Response.json({ id: row.id, status: parsed.data.status });
  } catch (error) {
    return serviceError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const access = await adminAccess();
    if (access.error) return access.error;
    const { id } = await params;
    const [row] = await db()
      .delete(applications)
      .where(eq(applications.id, id))
      .returning({ id: applications.id });
    if (!row) return fail("Application not found.", 404);
    return Response.json({ deleted: true, id: row.id });
  } catch (error) {
    return serviceError(error);
  }
}
