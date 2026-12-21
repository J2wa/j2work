import { createHash, randomBytes } from "node:crypto";
import { Resend } from "resend";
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
import { applicantEmailConfiguration } from "./email";
import { isMockMailDeliveryOnly } from "./p3-flags";

export const VERIFICATION_TOKEN_TTL_MS = 30 * 60 * 1000;

type VerificationEmailSender = (
  payload: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  },
  idempotencyKey: string,
) => Promise<{ data: { id: string } | null; error: unknown }>;

function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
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
 * authenticated applicant ID and their current email. Defaults to the local
 * persistent mock outbox; sends via Resend outside the DB transaction only
 * when CAREERS_MAIL_DELIVERY_MODE=live.
 */
export async function requestPersonalEmailVerification(
  applicantId: string,
  sender?: VerificationEmailSender,
) {
  const mockOnly = isMockMailDeliveryOnly();
  const liveConfig = mockOnly ? null : applicantEmailConfiguration();
  if (!mockOnly && !liveConfig) {
    return {
      ok: false as const,
      status: 503,
      error: "Email delivery is not configured.",
    };
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + VERIFICATION_TOKEN_TTL_MS);

  const txResult = await db().transaction(async (tx) => {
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

    // Keep raw token out of persisted outbox rows in live mode.
    await tx.insert(mockEmailOutbox).values({
      id: outboxId,
      kind: "email_verification",
      applicantId: applicant.id,
      recipientEmail: normalizedEmail,
      subject: "Verify your ACES Careers email address",
      verificationUrl: mockOnly
        ? verificationUrl
        : `${verificationBaseUrl()}/careers/profile`,
      tokenPreview: mockOnly ? rawToken : null,
      status: mockOnly ? "mock_delivered" : "queued",
      createdAt: now,
    });

    return {
      ok: true as const,
      alreadyVerified: false as const,
      deliveryMode: mockOnly ? ("mock" as const) : ("live" as const),
      verificationId,
      outboxId,
      expiresAt: expiresAt.toISOString(),
      _liveRecipient: mockOnly ? null : normalizedEmail,
      _liveUrl: mockOnly ? null : verificationUrl,
    };
  });

  if (!txResult.ok || txResult.alreadyVerified || txResult.deliveryMode === "mock") {
    if (!txResult.ok || txResult.alreadyVerified) return txResult;
    return {
      ok: true as const,
      alreadyVerified: false as const,
      deliveryMode: "mock" as const,
      verificationId: txResult.verificationId,
      outboxId: txResult.outboxId,
      expiresAt: txResult.expiresAt,
    };
  }

  const send: VerificationEmailSender =
    sender ||
    (async (message, idempotencyKey) => {
      const resend = new Resend(process.env.RESEND_API_KEY);
      return resend.emails.send(message, { idempotencyKey });
    });

  const safeUrl = txResult._liveUrl!;
  const payload = {
    from: liveConfig!.from,
    to: txResult._liveRecipient!,
    subject: "Verify your ACES Careers email address",
    text: `Confirm your personal email address for ACES Careers:\n\n${safeUrl}\n\nThis link expires at ${txResult.expiresAt}. If you did not request this, you can ignore this message.`,
    html: `<p>Confirm your personal email address for ACES Careers:</p><p><a href="${escapeHtml(safeUrl)}">Verify personal email</a></p><p>This link expires at ${escapeHtml(txResult.expiresAt)}. If you did not request this, you can ignore this message.</p>`,
  };

  try {
    const result = await send(payload, `email-verify/${txResult.verificationId}`);
    if (result.error || !result.data?.id) {
      throw new Error("VerificationEmailFailed");
    }
    await db()
      .update(mockEmailOutbox)
      .set({ status: "sent" })
      .where(eq(mockEmailOutbox.id, txResult.outboxId));
    return {
      ok: true as const,
      alreadyVerified: false as const,
      deliveryMode: "live" as const,
      verificationId: txResult.verificationId,
      outboxId: txResult.outboxId,
      expiresAt: txResult.expiresAt,
    };
  } catch {
    console.error("Verification email delivery failed.");
    await db()
      .update(mockEmailOutbox)
      .set({ status: "failed" })
      .where(eq(mockEmailOutbox.id, txResult.outboxId));
    return {
      ok: false as const,
      status: 502,
      error: "Could not deliver verification email. Please retry.",
    };
  }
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
