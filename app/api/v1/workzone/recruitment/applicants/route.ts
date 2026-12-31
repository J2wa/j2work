import { withQualifications } from "@/lib/linguists/store";
import { NextRequest, NextResponse } from "next/server";
import { serviceError } from "@/lib/http";
import {
  featureDisabledResponse,
  isUnifiedRecruitmentEnabled,
} from "@/lib/p3-flags";
import { verifyWorkzoneServiceRequest } from "@/lib/service-auth";
import { listRecruitmentApplicants } from "@/lib/unified-recruitment";

export async function GET(request: NextRequest) {
  try {
    if (!isUnifiedRecruitmentEnabled()) {
      return featureDisabledResponse("unified_recruitment");
    }

    const auth = verifyWorkzoneServiceRequest(request, "recruitment:read");
    if (!auth.ok) return auth.response;

    const sp = request.nextUrl.searchParams;
    const rawPage = sp.get("page");
    const rawLimit = sp.get("limit");

    const data = await listRecruitmentApplicants({
      search: sp.get("search") ?? undefined,
      applicationStatus: sp.get("applicationStatus") ?? undefined,
      consentState: sp.get("consentState") ?? undefined,
      emailVerified: sp.get("emailVerified") ?? undefined,
      onboardingStatus: sp.get("onboardingStatus") ?? undefined,
      sort: sp.get("sort") ?? undefined,
      page: rawPage && /^\d+$/.test(rawPage) ? Number.parseInt(rawPage, 10) : 1,
      limit: rawLimit && /^\d+$/.test(rawLimit) ? Number.parseInt(rawLimit, 10) : 25,
    });

    data.items = await withQualifications(data.items);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return serviceError(error);
  }
}
