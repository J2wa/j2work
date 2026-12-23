import { NextRequest, NextResponse } from "next/server";
import { adminAccess } from "@/lib/admin";
import { serviceError } from "@/lib/http";
import {
  featureDisabledResponse,
  isUnifiedRecruitmentEnabled,
} from "@/lib/p3-flags";
import { fetchWorkzoneRecruitmentProxy } from "@/lib/unified-recruitment";

export async function GET(request?: NextRequest) {
  try {
    if (!isUnifiedRecruitmentEnabled()) {
      return featureDisabledResponse("unified_recruitment");
    }

    const access = await adminAccess(request?.headers);
    if (access.error) return access.error;

    const proxied = await fetchWorkzoneRecruitmentProxy(
      "/api/v1/recruitment/projects",
      "GET",
      access.user!.id,
    );
    if (!proxied.ok) {
      return NextResponse.json(
        { error: proxied.error },
        { status: proxied.status },
      );
    }

    return NextResponse.json(proxied.data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return serviceError(error);
  }
}
