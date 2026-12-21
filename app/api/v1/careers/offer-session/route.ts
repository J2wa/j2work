import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { offerSessionRequestSchema } from "@/lib/validation";
import {
  featureDisabledResponse,
  isWorkzoneSignerEnabled,
} from "@/lib/p3-flags";
import {
  createCareersSignerAssertion,
  getSignerAdapterSecret,
} from "@/lib/signer-adapter";
import { reviewWorkzoneOfferViaLocalStub } from "@/lib/workzone-offer-stub";

export async function POST(request: NextRequest) {
  try {
    if (!isWorkzoneSignerEnabled()) {
      return featureDisabledResponse("workzone_signer_adapter");
    }
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);

    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const secret = getSignerAdapterSecret();
    if (!secret) {
      return NextResponse.json(
        {
          error: "Workzone signer adapter is not configured.",
          code: "signer_unconfigured",
        },
        { status: 503 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = offerSessionRequestSchema.safeParse(body);
    if (!parsed.success) {
      return fail(
        "Provide only offerId; applicant identity is always derived from your verified Careers session.",
        400,
      );
    }

    // Re-read current owner-side applicant record from Careers DB using the
    // verified session user ID. Never trust client-supplied applicantId or email.
    const applicant = await db().query.user.findFirst({
      where: eq(user.id, session.user.id),
    });
    if (!applicant || applicant.banned) {
      return fail("Account access is unavailable.", 403);
    }
    if (!applicant.emailVerified) {
      return NextResponse.json(
        {
          error: "Verify your personal email in ACES Careers before reviewing an individual Workzone offer.",
          code: "email_not_verified",
        },
        { status: 403 },
      );
    }

    const { token, payload } = createCareersSignerAssertion(
      {
        applicantId: applicant.id,
        sessionId: session.session.id,
        emailVerifiedAt: applicant.emailVerifiedAt,
      },
      secret,
    );

    const boundaryResult = reviewWorkzoneOfferViaLocalStub({
      assertionToken: token,
      offerId: parsed.data.offerId,
      secret,
    });
    if (!boundaryResult.ok) {
      return NextResponse.json(
        {
          error: boundaryResult.error,
          code: boundaryResult.code,
          boundaryMode: "local_stub",
        },
        { status: boundaryResult.status },
      );
    }

    return NextResponse.json(
      {
        schemaVersion: "1.0",
        boundaryMode: "local_stub",
        signer: {
          applicantId: payload.applicantId,
          sessionId: payload.sessionId,
          emailVerified: payload.emailVerified,
          emailVerifiedAt: payload.emailVerifiedAt,
          assertionId: payload.assertionId,
          issuedAt: payload.issuedAt,
          expiresAt: payload.expiresAt,
        },
        assertionToken: token,
        workzoneOfferBoundary: boundaryResult,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}
