import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { serviceError } from "@/lib/http";
import {
  featureDisabledResponse,
  isUnifiedRecruitmentEnabled,
} from "@/lib/p3-flags";
import { verifyWorkzoneServiceRequest } from "@/lib/service-auth";
import { applyWorkzoneOnboardingEvent } from "@/lib/unified-recruitment";

export async function POST(request: NextRequest) {
  try {
    if (!isUnifiedRecruitmentEnabled()) {
      return featureDisabledResponse("unified_recruitment");
    }

    const auth = verifyWorkzoneServiceRequest(request, "recruitment:sync");
    if (!auth.ok) return auth.response;

    const raw = await request.json().catch(() => null);
    if (!raw || typeof raw !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON payload.", code: "invalid_payload" },
        { status: 400 },
      );
    }

    const result = await applyWorkzoneOnboardingEvent(raw);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.code, code: result.code },
        { status: result.status },
      );
    }

    return NextResponse.json(
      {
        schemaVersion: "1.0",
        source: "aces-careers",
        ...result,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid onboarding sync event.", code: "invalid_event" },
        { status: 400 },
      );
    }
    return serviceError(error);
  }
}
