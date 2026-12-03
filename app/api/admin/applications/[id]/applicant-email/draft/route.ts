import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { db } from "@/lib/db";
import { applications, jobs, user } from "@/lib/db/schema";
import { AiListingError, draftApplicantEmail } from "@/lib/ai-listing";
import { applicantEmailDraftSchema } from "@/lib/validation";
import { allowAi } from "@/lib/limits";
import { fail, sameOrigin, serviceError } from "@/lib/http";

export const maxDuration = 60;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const access = await adminAccess();
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const parsed = applicantEmailDraftSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    if (!(await allowAi(access.user!.id, "polish"))) {
      return fail("Drafting limit reached for this hour. Try again later.", 429);
    }

    const { id } = await params;
    const [record] = await db()
      .select({
        applicantName: user.name,
        jobTitle: jobs.title,
        status: applications.status,
      })
      .from(applications)
      .innerJoin(user, eq(user.id, applications.applicantId))
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .where(eq(applications.id, id));

    if (!record) return fail("Application not found.", 404);

    const draft = await draftApplicantEmail({
      applicantName: record.applicantName,
      jobTitle: record.jobTitle,
      status: parsed.data.status || record.status,
      notes: parsed.data.notes,
    });

    return Response.json({ draft });
  } catch (error) {
    if (error instanceof AiListingError) {
      return fail(error.message, error.status);
    }
    return serviceError(error);
  }
}
