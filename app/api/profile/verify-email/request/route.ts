import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { sameOrigin, fail, serviceError } from "@/lib/http";
import { allowEmailVerificationRequest } from "@/lib/limits";
import {
  featureDisabledResponse,
  isEmailVerificationEnabled,
} from "@/lib/p3-flags";
import { requestPersonalEmailVerification } from "@/lib/email-verification";

export async function POST(request: NextRequest) {
  try {
    if (!isEmailVerificationEnabled()) {
      return featureDisabledResponse("email_verification");
    }
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const allowed = await allowEmailVerificationRequest(session.user.id);
    if (!allowed) {
      return fail(
        "Too many verification requests this hour. Please try again later.",
        429,
      );
    }

    const result = await requestPersonalEmailVerification(session.user.id);
    if (!result.ok) {
      return fail(result.error, result.status);
    }
    return Response.json(result);
  } catch (error) {
    return serviceError(error);
  }
}
