import { withQualifications } from "@/lib/linguists/store";
import { NextRequest, NextResponse } from "next/server";
import { serviceError } from "@/lib/http";
import {
  featureDisabledResponse,
  isUnifiedRecruitmentEnabled,
} from "@/lib/p3-flags";
import { verifyWorkzoneServiceRequest } from "@/lib/service-auth";
import { getRecruitmentApplicant } from "@/lib/unified-recruitment";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ applicantId: string }> },
) {
  try {
    if (!isUnifiedRecruitmentEnabled()) {
      return featureDisabledResponse("unified_recruitment");
    }

    const auth = verifyWorkzoneServiceRequest(request, "recruitment:read");
    if (!auth.ok) return auth.response;

    const { applicantId } = await params;
    const trimmed = applicantId.trim();
    if (!trimmed || trimmed.length > 100 || trimmed.includes("@")) {
      return NextResponse.json(
        {
          error:
            "Query applicants by stable applicantId only; emails are not accepted as identity.",
          code: "invalid_applicant_id",
        },
        { status: 400 },
      );
    }

    const record = await getRecruitmentApplicant(trimmed);
    if (!record) {
      return NextResponse.json(
        {
          error: "Applicant not found.",
          code: "applicant_not_found",
        },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        schemaVersion: "1.0",
        source: "aces-careers",
        applicant: (await withQualifications([record]))[0],
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}
