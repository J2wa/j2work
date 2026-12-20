import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "./db";
import {
  careersOutboxEvents,
  emailVerificationTokens,
  mockEmailOutbox,
  user,
} from "./db/schema";
import {
  CAREERS_EVENT_SCHEMA_VERSION,
  CAREERS_EVENT_SOURCE,
  resolveConsentState,
} from "./consent";

export const VERIFICATION_TOKEN_TTL_MS = 30 * 60 * 1000;

function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function verificationBaseUrl(): string {
  const raw =
    process.env.CAREERS_SITE_URL ||
    process.env.BETTER_AUTH_URL ||
    "http://localhost:3000";
  try {
    return new URL(raw).origin;
  } catch {
    return "http://localhost:3000";
  }
}

/**
 * Generates a personal email verification token bound strictly to the
 * authenticated applicant ID and their current email, delivering ONLY to the
 * local persistent mock outbox (zero external mail provider calls).
 */
export async function requestPersonalEmailVerification(applicantId: string) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + VERIFICATION_TOKEN_TTL_MS);

  return db().transaction(async (tx) => {
    const applicant = await tx.query.user.findFirst({
      where: eq(user.id, applicantId),
    });
    if (!applicant || applicant.banned) {
      return {
        ok: false as const,
        status: 403,
        error: "Account access is unavailable.",
      };
    }
    if (applicant.emailVerified) {
      return {
        ok: true as const,
        alreadyVerified: true as const,
        applicantId: applicant.id,
        emailVerifiedAt: applicant.emailVerifiedAt
          ? applicant.emailVerifiedAt.toISOString()
          : null,
      };
    }

    const normalizedEmail = applicant.email.trim().toLowerCase();
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = hashToken(rawToken);
    const verificationId = `ev_${crypto.randomUUID()}`;
    const outboxId = `mock_${crypto.randomUUID()}`;

    // Expire any prior unconsumed tokens for this applicant.
    await tx
      .update(emailVerificationTokens)
      .set({ consumedAt: now })
      .where(
        and(
          eq(emailVerificationTokens.applicantId, applicant.id),
          isNull(emailVerificationTokens.consumedAt),
        ),
      );

    await tx.insert(emailVerificationTokens).values({
      id: verificationId,
      applicantId: applicant.id,
      email: normalizedEmail,
      tokenHash,
      expiresAt,
      createdAt: now,
    });

    const verificationUrl = `${verificationBaseUrl()}/careers/profile?verifyToken=${encodeURIComponent(rawToken)}`;

    // Local mock delivery only — never calls Resend or any external provider.
    await tx.insert(mockEmailOutbox).values({
      id: outboxId,
      kind: "email_verification",
      applicantId: applicant.id,
      recipientEmail: normalizedEmail,
      subject: "Verify your ACES Careers email address",
      verificationUrl,
      tokenPreview: rawToken,
      status: "mock_delivered",
      createdAt: now,
    });

    return {
      ok: true as const,
      alreadyVerified: false as const,
      deliveryMode: "mock" as const,
      verificationId,
      outboxId,
      expiresAt: expiresAt.toISOString(),
    };
  });
}

/**
 * Confirms a personal email verification token strictly for the authenticated
 * applicant ID. A token belonging to another applicant (e.g. C1's token
 * submitted by C2) is rejected without revealing any account details.
 */
export async function confirmPersonalEmailVerification(
  applicantId: string,
  rawToken: string,
) {
  const cleaned = rawToken.trim();
  if (!cleaned || cleaned.length < 16 || cleaned.length > 256) {
    return {
      ok: false as const,
      status: 400,
      code: "invalid_token",
      error: "Invalid or expired verification token.",
    };
  }

  const now = new Date();
  const tokenHash = hashToken(cleaned);

  return db().transaction(async (tx) => {
    const applicant = await tx.query.user.findFirst({
      where: eq(user.id, applicantId),
    });
    if (!applicant || applicant.banned) {
      return {
        ok: false as const,
        status: 403,
        code: "account_unavailable",
        error: "Account access is unavailable.",
      };
    }

    const normalizedEmail = applicant.email.trim().toLowerCase();
    const [consumed] = await tx
      .update(emailVerificationTokens)
      .set({ consumedAt: now })
      .where(
        and(
          eq(emailVerificationTokens.tokenHash, tokenHash),
          eq(emailVerificationTokens.applicantId, applicant.id),
          eq(emailVerificationTokens.email, normalizedEmail),
          isNull(emailVerificationTokens.consumedAt),
          gt(emailVerificationTokens.expiresAt, now),
        ),
      )
      .returning();

    if (!consumed) {
      return {
        ok: false as const,
        status: 400,
        code: "invalid_or_expired_token",
        error: "Invalid or expired verification token.",
      };
    }

    const [updated] = await tx
      .update(user)
      .set({
        emailVerified: true,
        emailVerifiedAt: now,
        eligibilitySequence: sql`${user.eligibilitySequence} + 1`,
        updatedAt: now,
      })
      .where(eq(user.id, applicant.id))
      .returning();

    const consent = resolveConsentState(updated);
    await tx.insert(careersOutboxEvents).values({
      id: `evt_${crypto.randomUUID()}`,
      schemaVersion: CAREERS_EVENT_SCHEMA_VERSION,
      source: CAREERS_EVENT_SOURCE,
      type: "careers.eligibility.updated",
      applicantId: applicant.id,
      recordIdsJson: JSON.stringify({
        applicantId: applicant.id,
        verificationId: consumed.id,
      }),
      sequence: updated.eligibilitySequence,
      occurredAt: now,
      payloadJson: JSON.stringify({
        reason: "email_verified",
        emailVerified: true,
        consentState: consent.state,
        eligible: consent.state === "opted_in" && consent.current,
        suppressed: consent.state === "withdrawn",
      }),
    });

    return {
      ok: true as const,
      applicantId: updated.id,
      emailVerified: true as const,
      emailVerifiedAt: now.toISOString(),
      sequence: updated.eligibilitySequence,
    };
  });
}
