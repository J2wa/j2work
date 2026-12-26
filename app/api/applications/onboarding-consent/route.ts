import { NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { recordApplicationConsent } from "@/lib/application-consent";
import { ONBOARDING_NOTICE_VERSION } from "@/lib/consent-constants";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { featureDisabledResponse, isUnifiedRecruitmentEnabled } from "@/lib/p3-flags";

const schema = z.strictObject({
  applicationId: z.string().trim().min(1).max(120),
  decision: z.enum(["approved", "withdrawn"]),
  version: z.literal(ONBOARDING_NOTICE_VERSION),
});

export async function POST(request: NextRequest) {
  try {
    if (!isUnifiedRecruitmentEnabled()) return featureDisabledResponse("unified_recruitment");
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);
    if (session.session.impersonatedBy || session.user.role !== "user") {
      return fail("Only the applicant can make this decision.", 403);
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail("Refresh the page and review the current notice.");
    const { applicationId, decision, version } = parsed.data;
    const saved = await recordApplicationConsent(session.user.id, applicationId, decision, version);
    if (!saved) return fail("This application is unavailable. Refresh and check its status.", 409);
    return Response.json({ ok: true });
  } catch (error) {
    return serviceError(error);
  }
}
