import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminAccess } from "@/lib/admin";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import {
  featureDisabledResponse,
  isUnifiedRecruitmentEnabled,
} from "@/lib/p3-flags";
import { checkWorkzoneAccountStatuses } from "@/lib/workzone-account-detection";

export async function POST(request: NextRequest) {
  try {
    if (!isUnifiedRecruitmentEnabled()) {
      return featureDisabledResponse("unified_recruitment");
    }

    if (!sameOrigin(request)) {
      return fail("Request origin rejected.", 403);
    }

    const access = await adminAccess(request.headers);
    if (access.error) return access.error;

    const result = await checkWorkzoneAccountStatuses(
      access.user!.id,
      await request.json(),
    );

    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return fail("Check account verification request fields.", 400);
    }
    return serviceError(error);
  }
}
