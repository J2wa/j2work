import { NextRequest } from "next/server";
import { recruiterAccess } from "@/lib/recruiter";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { allowRecruiterAction } from "@/lib/limits";
import { emailedApplicationIntakeSchema } from "@/lib/validation";
import {
  featureDisabledResponse,
  isRecruiterResolutionEnabled,
} from "@/lib/p3-flags";
import {
  createEmailedApplicationIntake,
  listEmailedApplicationIntakes,
} from "@/lib/recruiter-resolution";

export async function GET(request: NextRequest) {
  try {
    if (!isRecruiterResolutionEnabled()) {
      return featureDisabledResponse("recruiter_resolution");
    }
    const access = await recruiterAccess();
    if (access.error) return access.error;

    const rawLimit = Number.parseInt(
      request.nextUrl.searchParams.get("limit") || "50",
      10,
    );
    const items = await listEmailedApplicationIntakes(
      Number.isFinite(rawLimit) ? rawLimit : 50,
    );
    return Response.json({ items });
  } catch (error) {
    return serviceError(error);
  }
}

export async function POST(request: NextRequest) {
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
    const parsed = emailedApplicationIntakeSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    const result = await createEmailedApplicationIntake(
      access.user!.id,
      parsed.data,
    );
    if (!result.ok) {
      return Response.json(
        { error: result.error, code: result.code },
        { status: result.status },
      );
    }
    return Response.json(result, { status: 201 });
  } catch (error) {
    return serviceError(error);
  }
}
