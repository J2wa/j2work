import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { readResume } from "@/lib/careers-storage";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { fail, serviceError } from "@/lib/http";
import { submittedResumeExtension } from "@/lib/resume";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ applicantId: string }> },
) {
  try {
    const access = await adminAccess();
    if (access.error) return access.error;

    const { applicantId } = await params;
    const account = await db().query.user.findFirst({
      where: eq(user.id, applicantId),
      columns: { resumeUrl: true, resumeName: true },
    });
    if (!account?.resumeUrl) return fail("Applicant résumé not found.", 404);

    const result = await readResume(account.resumeUrl, applicantId);
    if (!result) return fail("Applicant résumé not found.", 404);

    const ext = submittedResumeExtension(account.resumeUrl);
    const inline =
      ext === "pdf" && request.nextUrl.searchParams.get("preview") === "1";
    const safeName =
      account.resumeName?.replace(/[^\w.\- ]+/g, "_").slice(0, 100) ||
      `resume.${ext}`;

    return new Response(result.body, {
      headers: {
        "Content-Type": inline ? "application/pdf" : "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safeName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return serviceError(error);
  }
}
