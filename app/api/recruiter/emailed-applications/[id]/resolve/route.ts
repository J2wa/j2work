import { NextRequest } from "next/server";
import { recruiterAccess } from "@/lib/recruiter";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { allowRecruiterAction } from "@/lib/limits";
import { resolveEmailedApplicationSchema } from "@/lib/validation";
import {
  featureDisabledResponse,
  isRecruiterResolutionEnabled,
} from "@/lib/p3-flags";
import { resolveEmailedApplication } from "@/lib/recruiter-resolution";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!isRecruiterResolutionEnabled()) {
      return featureDisabledResponse("recruiter_resolution");
    }
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const access = await recruiterAccess();
    if (access.error) return access.error;

    if (!(await allowRecruiterAction(access.user!.id))) {
      return fail("Too many recruiter requests this hour. Try again later.", 429);
    }

    const body = await request.json().catch(() => null);
    const parsed = resolveEmailedApplicationSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    const { id } = await params;
    const result = await resolveEmailedApplication(
      access.user!.id,
      id,
      parsed.data,
    );
    if (!result.ok) {
      return Response.json(
        { error: result.error, code: result.code },
        { status: result.status },
      );
    }
    return Response.json(result);
  } catch (error) {
    return serviceError(error);
  }
}
