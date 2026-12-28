import { readResume } from "@/lib/careers-storage";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { fail, serviceError } from "@/lib/http";
export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);
    const applicant = await db().query.user.findFirst({
      where: eq(user.id, session.user.id),
    });
    if (!applicant?.resumeUrl) return fail("Resume not found.", 404);
    const result = await readResume(applicant.resumeUrl, session.user.id);
    if (!result) return fail("Resume not found.", 404);
    const name = (applicant.resumeName || "resume.pdf").replace(
      /[^a-zA-Z0-9._ -]/g,
      "_",
    );
    const inline =
      request.nextUrl.searchParams.get("preview") === "1" &&
      /\.pdf$/i.test(applicant.resumeName ?? applicant.resumeUrl);
    return new Response(result.body, {
      headers: {
        "Content-Type": inline ? "application/pdf" : "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return serviceError(error);
  }
}
