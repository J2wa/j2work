import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { sameOrigin, fail, serviceError } from "@/lib/http";
import { consentDecisionSchema } from "@/lib/validation";
import {
  featureDisabledResponse,
  isEmailVerificationEnabled,
  isWorkzoneEligibilityEnabled,
} from "@/lib/p3-flags";
import {
  recordTalentPoolOptIn,
  withdrawTalentPoolConsent,
} from "@/lib/consent";

export async function POST(request: NextRequest) {
  try {
    if (!isEmailVerificationEnabled() && !isWorkzoneEligibilityEnabled()) {
      return featureDisabledResponse("versioned_consent");
    }
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const body = await request.json().catch(() => null);
    const parsed = consentDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    if (parsed.data.decision === "opted_in") {
      if (!parsed.data.privacyNoticeVersion) {
        return fail("Specify the privacyNoticeVersion to opt in.", 400);
      }
      const result = await recordTalentPoolOptIn({
        applicantId: session.user.id,
        privacyNoticeVersion: parsed.data.privacyNoticeVersion,
        source: "consent_api",
      });
      if (!result.ok) return fail(result.error, result.status);
      return Response.json(result);
    }

    const result = await withdrawTalentPoolConsent({
      applicantId: session.user.id,
      source: "consent_api",
    });
    if (!result.ok) return fail(result.error, result.status);
    return Response.json(result);
  } catch (error) {
    return serviceError(error);
  }
}
