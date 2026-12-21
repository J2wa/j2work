import { NextRequest, NextResponse } from "next/server";
import { serviceError } from "@/lib/http";
import {
  featureDisabledResponse,
  isWorkzoneEligibilityEnabled,
} from "@/lib/p3-flags";
import { verifyWorkzoneServiceRequest } from "@/lib/service-auth";
import { listCareersOutboxEvents } from "@/lib/eligibility";

export async function GET(request: NextRequest) {
  try {
    if (!isWorkzoneEligibilityEnabled()) {
      return featureDisabledResponse("workzone_eligibility");
    }

    const auth = verifyWorkzoneServiceRequest(request, "events:read");
    if (!auth.ok) return auth.response;

    const sp = request.nextUrl.searchParams;
    const applicantId = sp.get("applicantId")?.trim() || undefined;
    const rawAfter = sp.get("afterSequence");
    const afterSequence =
      rawAfter !== null && /^\d+$/.test(rawAfter)
        ? Number.parseInt(rawAfter, 10)
        : undefined;
    const rawLimit = sp.get("limit");
    const limit =
      rawLimit !== null && /^\d+$/.test(rawLimit)
        ? Number.parseInt(rawLimit, 10)
        : 50;

    const events = await listCareersOutboxEvents({
      applicantId,
      afterSequence,
      limit,
    });

    return NextResponse.json(
      {
        schemaVersion: "1.0",
        source: "aces-careers",
        events,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}
