import { NextRequest, NextResponse } from "next/server";
import { fail, serviceError } from "@/lib/http";
import { eligibilityBatchQuerySchema } from "@/lib/validation";
import {
  featureDisabledResponse,
  isWorkzoneEligibilityEnabled,
} from "@/lib/p3-flags";
import { verifyWorkzoneServiceRequest } from "@/lib/service-auth";
import { getBatchApplicantEligibility } from "@/lib/eligibility";

export async function POST(request: NextRequest) {
  try {
    if (!isWorkzoneEligibilityEnabled()) {
      return featureDisabledResponse("workzone_eligibility");
    }

    const auth = verifyWorkzoneServiceRequest(request, "eligibility:read");
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    const parsed = eligibilityBatchQuerySchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    if (parsed.data.applicantIds.some((id) => id.includes("@"))) {
      return NextResponse.json(
        {
          error: "Query eligibility by stable applicantId only; emails are not accepted as identity.",
          code: "invalid_applicant_id",
          failClosed: true,
        },
        { status: 400 },
      );
    }

    const items = await getBatchApplicantEligibility(parsed.data.applicantIds);
    return NextResponse.json(
      {
        schemaVersion: "1.0",
        source: "aces-careers",
        items,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}
