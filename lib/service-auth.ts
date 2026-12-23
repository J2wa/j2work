import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export type WorkzoneScope =
  | "eligibility:read"
  | "events:read"
  | "recruitment:read"
  | "recruitment:invite"
  | "password:reset"
  | "recruitment:sync";

const ALLOWED_SERVICE_ID = "workzone";

function constantTimeMatch(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

/**
 * Narrowly scoped server-to-server authorization for Workzone calls into
 * Careers. Fails closed when unconfigured, unauthenticated, or mismatched.
 * Never trusts email addresses or client-supplied role headers.
 */
export function verifyWorkzoneServiceRequest(
  request: NextRequest,
  scope: WorkzoneScope,
):
  | {
      ok: true;
      serviceId: "workzone";
      scope: WorkzoneScope;
      delegatedActorId: string | null;
    }
  | { ok: false; response: NextResponse } {
  const configuredToken = process.env.CAREERS_WORKZONE_SERVICE_TOKEN?.trim();
  if (!configuredToken || configuredToken.length < 24) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Workzone eligibility service is not configured.",
          code: "service_unconfigured",
          failClosed: true,
        },
        { status: 503 },
      ),
    };
  }

  const serviceHeader = request.headers.get("x-aces-service")?.trim().toLowerCase();
  if (serviceHeader !== ALLOWED_SERVICE_ID) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Unauthorized service caller.",
          code: "invalid_service_identity",
          failClosed: true,
        },
        { status: 403 },
      ),
    };
  }

  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Service authentication required.",
          code: "missing_service_token",
          failClosed: true,
        },
        { status: 401 },
      ),
    };
  }

  const presented = authHeader.slice("Bearer ".length).trim();
  if (!presented || !constantTimeMatch(presented, configuredToken)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Invalid service credentials.",
          code: "invalid_service_token",
          failClosed: true,
        },
        { status: 401 },
      ),
    };
  }

  // Optional opaque actor ID passed by Workzone for audit correlation only;
  // never trusted for privilege escalation.
  const rawActor = request.headers.get("x-aces-actor-id")?.trim() || null;
  const delegatedActorId =
    rawActor && /^[a-zA-Z0-9_-]{2,80}$/.test(rawActor) ? rawActor : null;

  return {
    ok: true,
    serviceId: "workzone",
    scope,
    delegatedActorId,
  };
}
