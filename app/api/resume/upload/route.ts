import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { uploads } from "@/lib/db/schema";
import { sameOrigin, fail, serviceError } from "@/lib/http";
import { resumeError, resumeTypes } from "@/lib/validation";
import { allowUpload } from "@/lib/limits";
import { createUploadUrl } from "@/lib/careers-storage";

export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in before uploading.", 401);
    const body = await request.json().catch(() => null);
    if (typeof body?.filename !== "string" || !Number.isSafeInteger(body.size))
      return fail("Refresh the page and select your resume again.");
    const filename = String(body.filename)
      .replace(/[\x00-\x1f\x7f/\\]/g, "")
      .trim();
    const error = resumeError({ name: filename, size: body.size, type: "" });
    if (error) return fail(error);
    const applicantId = session.user.id;
    if (!(await allowUpload(applicantId)))
      return fail("Upload limit reached. Please try again in an hour.", 429);
    const pdf = /\.pdf$/i.test(filename);
    const pathname =
      "resumes/" +
      applicantId +
      "/" +
      crypto.randomUUID() +
      (pdf ? ".pdf" : ".docx");
    const url = await createUploadUrl(pathname);
    await db()
      .insert(uploads)
      .values({
        id: crypto.randomUUID(),
        applicantId,
        pathname,
        filename:
          filename.length > 180
            ? filename.slice(0, 175) + (pdf ? ".pdf" : ".docx")
            : filename,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      });
    return Response.json(
      { pathname, url, contentType: resumeTypes[pdf ? 0 : 1] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}
