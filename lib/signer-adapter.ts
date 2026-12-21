import { createHmac, timingSafeEqual } from "node:crypto";

export const SIGNER_ASSERTION_SCHEMA_VERSION = "1.0";
export const SIGNER_ASSERTION_ISSUER = "aces-careers";
export const SIGNER_ASSERTION_AUDIENCE = "aces-workzone";
export const SIGNER_ASSERTION_PURPOSE = "offer_review_session";
export const SIGNER_ASSERTION_TTL_MS = 5 * 60 * 1000;

export interface CareersSignerAssertionPayload {
  schemaVersion: "1.0";
  assertionId: string;
  issuer: "aces-careers";
  audience: "aces-workzone";
  purpose: "offer_review_session";
  applicantId: string;
  sessionId: string;
  emailVerified: true;
  emailVerifiedAt: string | null;
  issuedAt: string;
  expiresAt: string;
}

export function getSignerAdapterSecret(): string | null {
  const configured = process.env.CAREERS_WORKZONE_SIGNER_SECRET?.trim();
  if (!configured || configured.length < 24) return null;
  return configured;
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`aces-signer-v1.${encodedPayload}`)
    .digest("base64url");
}

/**
 * Mints a short-lived, HMAC-signed verified signer identity assertion derived
 * strictly from the authenticated Careers session. Contains NO project terms,
 * signatures, private files, or activation decisions.
 */
export function createCareersSignerAssertion(
  input: {
    applicantId: string;
    sessionId: string;
    emailVerifiedAt: Date | null;
    now?: Date;
  },
  secret: string,
): { token: string; payload: CareersSignerAssertionPayload } {
  const now = input.now ?? new Date();
  const expiresAt = new Date(now.getTime() + SIGNER_ASSERTION_TTL_MS);

  const payload: CareersSignerAssertionPayload = {
    schemaVersion: SIGNER_ASSERTION_SCHEMA_VERSION,
    assertionId: `csa_${crypto.randomUUID()}`,
    issuer: SIGNER_ASSERTION_ISSUER,
    audience: SIGNER_ASSERTION_AUDIENCE,
    purpose: SIGNER_ASSERTION_PURPOSE,
    applicantId: input.applicantId,
    sessionId: input.sessionId,
    emailVerified: true,
    emailVerifiedAt: input.emailVerifiedAt
      ? input.emailVerifiedAt.toISOString()
      : null,
    issuedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = signPayload(encoded, secret);
  return {
    token: `${encoded}.${signature}`,
    payload,
  };
}

/**
 * Verifies a Careers signer assertion token in constant time.
 */
export function verifyCareersSignerAssertion(
  token: string,
  secret: string,
  now = new Date(),
):
  | { ok: true; payload: CareersSignerAssertionPayload }
  | { ok: false; code: string; error: string } {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      ok: false,
      code: "malformed_assertion",
      error: "Signer assertion is malformed.",
    };
  }
  const [encoded, presentedSig] = parts;
  const expectedSig = signPayload(encoded, secret);

  const a = Buffer.from(presentedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return {
      ok: false,
      code: "invalid_signature",
      error: "Signer assertion signature is invalid.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return {
      ok: false,
      code: "invalid_payload",
      error: "Signer assertion payload could not be decoded.",
    };
  }

  const candidate = parsed as Partial<CareersSignerAssertionPayload>;
  if (
    candidate.schemaVersion !== SIGNER_ASSERTION_SCHEMA_VERSION ||
    candidate.issuer !== SIGNER_ASSERTION_ISSUER ||
    candidate.audience !== SIGNER_ASSERTION_AUDIENCE ||
    candidate.purpose !== SIGNER_ASSERTION_PURPOSE ||
    candidate.emailVerified !== true ||
    typeof candidate.applicantId !== "string" ||
    !candidate.applicantId ||
    typeof candidate.sessionId !== "string" ||
    !candidate.sessionId ||
    typeof candidate.expiresAt !== "string"
  ) {
    return {
      ok: false,
      code: "invalid_claims",
      error: "Signer assertion claims are invalid.",
    };
  }

  const expiresMs = Date.parse(candidate.expiresAt);
  if (!Number.isFinite(expiresMs) || expiresMs <= now.getTime()) {
    return {
      ok: false,
      code: "assertion_expired",
      error: "Signer assertion has expired.",
    };
  }

  return {
    ok: true,
    payload: candidate as CareersSignerAssertionPayload,
  };
}
