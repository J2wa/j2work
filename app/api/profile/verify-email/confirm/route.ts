import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { sameOrigin, fail, serviceError } from "@/lib/http";
import { verifyEmailConfirmSchema } from "@/lib/validation";
import {
  featureDisabledResponse,
  isEmailVerificationEnabled,
} from "@/lib/p3-flags";
import { confirmPersonalEmailVerification } from "@/lib/email-verification";

export async function POST(request: NextRequest) {
  try {
    if (!isEmailVerificationEnabled()) {
      return featureDisabledResponse("email_verification");
    }
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const body = await request.json().catch(() => null);
    const parsed = verifyEmailConfirmSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    const result = await confirmPersonalEmailVerification(
      session.user.id,
      parsed.data.token,
    );
    if (!result.ok) {
      return fail(result.error, result.status);
    }
    return Response.json(result);
  } catch (error) {
    return serviceError(error);
  }
}
