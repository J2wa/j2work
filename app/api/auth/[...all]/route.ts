import { NextRequest } from "next/server";
import { recoveryConfig } from "@/lib/password-recovery";
import { auth } from "@/lib/auth";
import { signupSchema, loginSchema } from "@/lib/validation";
import { serializeInterestedRoles } from "@/lib/role-catalog";
import { fail, serviceError } from "@/lib/http";
import { adminAccess } from "@/lib/admin";
import { sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    if (request.nextUrl.pathname.startsWith("/api/auth/admin/")) {
      const access = await adminAccess();
      if (access.error) return access.error;
    }
    return await auth().handler(request);
  } catch (error) {
    return serviceError(error);
  }
}
export async function POST(request: NextRequest) {
  try {
    const path = request.nextUrl.pathname;
    if (
      path.endsWith("/request-password-reset") ||
      path.endsWith("/reset-password")
    ) {
      if (!sameOrigin(request)) return fail("Invalid origin.", 403);
      if (path.endsWith("/request-password-reset") && !recoveryConfig())
        return fail("Password recovery is temporarily unavailable.", 503);
    }
    if (path.startsWith("/api/auth/admin/") && !sameOrigin(request))
      return fail("Invalid origin.", 403);
    if (path.endsWith("/update-user"))
      return fail("Use the profile settings page.", 403);
    if (path.endsWith("/sign-up/email")) {
      const body = await request.clone().json();
      const result = signupSchema.safeParse(body);
      if (!result.success)
        return Response.json(
          {
            message: result.error.issues[0].message,
            errors: result.error.flatten().fieldErrors,
          },
          { status: 400 },
        );
      const normalized = new Request(request.url, {
        method: request.method,
        headers: new Headers(request.headers),
        body: JSON.stringify({
          ...body,
          ...result.data,
          interestedRoles: serializeInterestedRoles(
            result.data.interestedRoles,
          ),
        }),
      });
      return await auth().handler(normalized);
    }
    if (path.endsWith("/sign-in/email")) {
      const body = await request.clone().json();
      const result = loginSchema.safeParse(body);
      if (!result.success)
        return Response.json(
          {
            message: result.error.issues[0].message,
            errors: result.error.flatten().fieldErrors,
          },
          { status: 400 },
        );
      const normalized = new Request(request.url, {
        method: request.method,
        headers: new Headers(request.headers),
        body: JSON.stringify({ ...body, ...result.data }),
      });
      return await auth().handler(normalized);
    }
    if (request.nextUrl.pathname.startsWith("/api/auth/admin/")) {
      const access = await adminAccess();
      if (access.error) return access.error;
    }
    return await auth().handler(request);
  } catch (error) {
    return serviceError(error);
  }
}
