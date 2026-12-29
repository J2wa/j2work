import { readResume } from "@/lib/careers-storage";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { db } from "@/lib/db";
import { applications } from "@/lib/db/schema";
import { fail, serviceError } from "@/lib/http";
import { submittedResumeExtension } from "@/lib/resume";
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await adminAccess();
    if (access.error) return access.error;
    const { id } = await params;
    const application = await db().query.applications.findFirst({
      where: eq(applications.id, id),
    });
    if (!application?.resumeUrl) return fail("Application not found.", 404);
    // Use the immutable resume stored with the application.
    const result = await readResume(
      application.resumeUrl,
      application.applicantId,
    );
    if (!result) return fail("Resume not found.", 404);
    const ext = submittedResumeExtension(application.resumeUrl);
    const inline =
      ext === "pdf" && request.nextUrl.searchParams.get("preview") === "1";
    return new Response(result.body, {
      headers: {
        "Content-Type": inline ? "application/pdf" : "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="resume.${ext}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return serviceError(error);
  }
}
