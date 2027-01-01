import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { getSession } from "@/lib/auth";
import { adminAccess } from "@/lib/admin";
import { hasBasicSkillProfile, hasProfilePhoto } from "@/lib/assessment-gates";
import { parseStringListJson } from "@/lib/consent";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { sameOrigin, fail, serviceError } from "@/lib/http";
import { allowLinguistAction } from "@/lib/limits";
import { executeAction, Invalid } from "@/lib/linguists/actions";

export async function POST(req: NextRequest) {
  try {
    if (!sameOrigin(req)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Sign in first.", 401);
    if (Number(req.headers.get("content-length")) > 1500000)
      return fail("The recording is too large.", 413);
    if (!(await allowLinguistAction(session.user.id)))
      return fail("Please wait before trying again.", 429);
    const data = await req.json();
    const admin = ["publish", "retire", "claim", "release", "review"].includes(
      data?.action,
    );
    if (admin) {
      const access = await adminAccess(req.headers);
      if (access.error) return access.error;
    } else if (
      ["start", "answer", "submit", "request"].includes(String(data?.action))
    ) {
      const account = await db().query.user.findFirst({
        where: eq(user.id, session.user.id),
        columns: {
          banned: true,
          image: true,
          name: true,
          timeZone: true,
          skillsJson: true,
          languagesJson: true,
        },
      });
      if (!account || account.banned) {
        return fail("Account access is unavailable.", 403);
      }
      if (!hasProfilePhoto(account.image)) {
        return Response.json(
          {
            error:
              "Upload a profile photo first before starting language assessments.",
            code: "profile_photo_required",
          },
          { status: 403, headers: { "Cache-Control": "private, no-store" } },
        );
      }
      const basicProfile = hasBasicSkillProfile({
        name: account.name,
        timeZone: account.timeZone,
        skills: parseStringListJson(account.skillsJson),
        languages: parseStringListJson(account.languagesJson),
      });
      if (!basicProfile.ok) {
        return Response.json(
          {
            error: `Complete your profile (${basicProfile.missing.join(", ")}) before starting language assessments.`,
            code: "profile_details_required",
            missing: basicProfile.missing,
          },
          { status: 403, headers: { "Cache-Control": "private, no-store" } },
        );
      }
    }
    return Response.json(await executeAction(data, session.user.id, admin), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    if (e instanceof Invalid) return fail(e.message, 409);
    if (e instanceof ZodError)
      return fail(e.issues[0].path.join(" · ") + " — " + e.issues[0].message);
    if (e instanceof SyntaxError) return fail("Check your submission.");
    return serviceError(e);
  }
}
