import { NextRequest, NextResponse } from "next/server";
import { serviceError } from "@/lib/http";
import {
  featureDisabledResponse,
  isWorkzoneEligibilityEnabled,
} from "@/lib/p3-flags";
import { verifyWorkzoneServiceRequest } from "@/lib/service-auth";
import { getApplicantEligibility } from "@/lib/eligibility";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ applicantId: string }> },
) {
  try {
    if (!isWorkzoneEligibilityEnabled()) {
      return featureDisabledResponse("workzone_eligibility");
    }

    const auth = verifyWorkzoneServiceRequest(request, "eligibility:read");
    if (!auth.ok) return auth.response;

    const { applicantId } = await params;
    const trimmedId = applicantId.trim();
    if (!trimmedId || trimmedId.length > 80 || trimmedId.includes("@")) {
      return NextResponse.json(
        {
          error: "Query eligibility by stable applicantId only; emails are not accepted as identity.",
          code: "invalid_applicant_id",
          eligible: false,
          failClosed: true,
        },
        { status: 400 },
      );
    }

    const record = await getApplicantEligibility(trimmedId);
    if (!record) {
      return NextResponse.json(
        {
          schemaVersion: "1.0",
          source: "aces-careers",
          applicantId: trimmedId,
          eligible: false,
          suppressed: false,
          eligibilityReason: "applicant_not_found",
          failClosed: true,
        },
        { status: 404 },
      );
    }

    return NextResponse.json(record, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return serviceError(error);
  }
}
