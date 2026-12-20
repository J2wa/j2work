import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import {
  applicantConsentEvents,
  careersOutboxEvents,
  talentPoolOutreachQueue,
  user,
} from "./db/schema";

import {
  CURRENT_PRIVACY_NOTICE_VERSION,
  CAREERS_EVENT_SOURCE,
  CAREERS_EVENT_SCHEMA_VERSION,
} from "./consent-constants";

export {
  CURRENT_PRIVACY_NOTICE_VERSION,
  CAREERS_EVENT_SOURCE,
  CAREERS_EVENT_SCHEMA_VERSION,
};

export type ResolvedConsentState =
  | "opted_in"
  | "withdrawn"
  | "legacy_missing_version"
  | "not_opted_in";

export interface ResolvedConsent {
  state: ResolvedConsentState;
  current: boolean;
  privacyNoticeVersion: string | null;
  decidedAt: string | null;
  withdrawnAt: string | null;
}

/**
 * Resolves current versioned talent-pool consent without EVER upgrading a
 * legacy boolean (`talentPoolOptIn === true` with no version/status) or
 * missing record into valid new consent.
 */
export function resolveConsentState(applicant: {
  talentPoolOptIn: boolean;
  talentPoolConsentStatus: "opted_in" | "withdrawn" | null;
  talentPoolConsentVersion: string | null;
  talentPoolConsentDecidedAt: Date | null;
  talentPoolWithdrawnAt: Date | null;
}): ResolvedConsent {
  if (applicant.talentPoolConsentStatus === "withdrawn") {
    return {
      state: "withdrawn",
      current: false,
      privacyNoticeVersion: applicant.talentPoolConsentVersion ?? null,
      decidedAt: applicant.talentPoolConsentDecidedAt
        ? applicant.talentPoolConsentDecidedAt.toISOString()
        : null,
      withdrawnAt: applicant.talentPoolWithdrawnAt
        ? applicant.talentPoolWithdrawnAt.toISOString()
        : null,
    };
  }

  if (
    applicant.talentPoolConsentStatus === "opted_in" &&
    applicant.talentPoolOptIn === true &&
    Boolean(applicant.talentPoolConsentVersion) &&
    applicant.talentPoolConsentDecidedAt != null
  ) {
    return {
      state: "opted_in",
      current:
        applicant.talentPoolConsentVersion === CURRENT_PRIVACY_NOTICE_VERSION,
      privacyNoticeVersion: applicant.talentPoolConsentVersion,
      decidedAt: applicant.talentPoolConsentDecidedAt.toISOString(),
      withdrawnAt: null,
    };
  }

  if (applicant.talentPoolOptIn === true) {
    return {
      state: "legacy_missing_version",
      current: false,
      privacyNoticeVersion: null,
      decidedAt: null,
      withdrawnAt: null,
    };
  }

  return {
    state: "not_opted_in",
    current: false,
    privacyNoticeVersion: null,
    decidedAt: null,
    withdrawnAt: null,
  };
}

export function parseStringListJson(raw: unknown, maxItems = 30): string[] {
  if (Array.isArray(raw)) {
    return [
      ...new Set(
        raw
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, maxItems),
      ),
    ];
  }
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parseStringListJson(parsed, maxItems);
  } catch {
    return [];
  }
  return [];
}

export function serializeStringListJson(
  items: string[],
  maxItems = 30,
): string {
  return JSON.stringify(parseStringListJson(items, maxItems));
}

export interface CareersVersionedEvent {
  id: string;
  schemaVersion: string;
  source: string;
  type: string;
  recordIds: Record<string, string | string[]>;
  sequence: number;
  occurredAt: string;
  payload: Record<string, unknown>;
}

/**
 * Records an explicit, versioned talent-pool opt-in for the verified applicant.
 * Rejects missing or outdated privacy notice versions.
 */
export async function recordTalentPoolOptIn(input: {
  applicantId: string;
  privacyNoticeVersion: string;
  source: "signup" | "profile" | "consent_api";
}): Promise<{
  ok: true;
  sequence: number;
  consent: ResolvedConsent;
  eventId: string;
} | { ok: false; code: "invalid_notice_version" | "account_unavailable"; error: string; status: number }> {
  if (input.privacyNoticeVersion !== CURRENT_PRIVACY_NOTICE_VERSION) {
    return {
      ok: false,
      code: "invalid_notice_version",
      error: `Current privacy notice version (${CURRENT_PRIVACY_NOTICE_VERSION}) must be explicitly accepted.`,
      status: 400,
    };
  }

  const now = new Date();
  return db().transaction(async (tx) => {
    const existing = await tx.query.user.findFirst({
      where: eq(user.id, input.applicantId),
    });
    if (!existing || existing.banned) {
      return {
        ok: false as const,
        code: "account_unavailable" as const,
        error: "Account access is unavailable.",
        status: 403,
      };
    }

    const [updated] = await tx
      .update(user)
      .set({
        talentPoolOptIn: true,
        talentPoolConsentStatus: "opted_in",
        talentPoolConsentVersion: input.privacyNoticeVersion,
        talentPoolConsentDecidedAt: now,
        talentPoolWithdrawnAt: null,
        eligibilitySequence: sql`${user.eligibilitySequence} + 1`,
        updatedAt: now,
      })
      .where(eq(user.id, input.applicantId))
      .returning();

    const consentEventId = `ce_${crypto.randomUUID()}`;
    await tx.insert(applicantConsentEvents).values({
      id: consentEventId,
      applicantId: input.applicantId,
      decision: "opted_in",
      privacyNoticeVersion: input.privacyNoticeVersion,
      decidedAt: now,
      source: input.source,
    });

    const eventId = `evt_${crypto.randomUUID()}`;
    await tx.insert(careersOutboxEvents).values({
      id: eventId,
      schemaVersion: CAREERS_EVENT_SCHEMA_VERSION,
      source: CAREERS_EVENT_SOURCE,
      type: "careers.eligibility.updated",
      applicantId: input.applicantId,
      recordIdsJson: JSON.stringify({
        applicantId: input.applicantId,
        consentEventId,
      }),
      sequence: updated.eligibilitySequence,
      occurredAt: now,
      payloadJson: JSON.stringify({
        reason: "consent_opted_in",
        consentState: "opted_in",
        privacyNoticeVersion: input.privacyNoticeVersion,
        eligible: updated.emailVerified === true && !updated.banned,
        suppressed: false,
      }),
    });

    return {
      ok: true as const,
      sequence: updated.eligibilitySequence,
      consent: resolveConsentState(updated),
      eventId,
    };
  });
}

/**
 * Withdraws talent-pool consent for the verified applicant:
 * - Preserves individual job applications unchanged
 * - Marks consent as withdrawn with timestamp and version
 * - Cancels all queued talent-pool outreach for the applicant
 * - Emits a minimal, non-PII versioned withdrawal event
 */
export async function withdrawTalentPoolConsent(input: {
  applicantId: string;
  source: "profile" | "consent_api";
}): Promise<
  | {
      ok: true;
      sequence: number;
      consent: ResolvedConsent;
      cancelledOutreachIds: string[];
      event: CareersVersionedEvent;
    }
  | { ok: false; code: "account_unavailable"; error: string; status: number }
> {
  const now = new Date();
  return db().transaction(async (tx) => {
    const existing = await tx.query.user.findFirst({
      where: eq(user.id, input.applicantId),
    });
    if (!existing || existing.banned) {
      return {
        ok: false as const,
        code: "account_unavailable" as const,
        error: "Account access is unavailable.",
        status: 403,
      };
    }

    const version =
      existing.talentPoolConsentVersion || CURRENT_PRIVACY_NOTICE_VERSION;

    const [updated] = await tx
      .update(user)
      .set({
        talentPoolOptIn: false,
        talentPoolConsentStatus: "withdrawn",
        talentPoolConsentVersion: version,
        talentPoolConsentDecidedAt: now,
        talentPoolWithdrawnAt: now,
        eligibilitySequence: sql`${user.eligibilitySequence} + 1`,
        updatedAt: now,
      })
      .where(eq(user.id, input.applicantId))
      .returning();

    const consentEventId = `ce_${crypto.randomUUID()}`;
    await tx.insert(applicantConsentEvents).values({
      id: consentEventId,
      applicantId: input.applicantId,
      decision: "withdrawn",
      privacyNoticeVersion: version,
      decidedAt: now,
      source: input.source,
    });

    const cancelledRows = await tx
      .update(talentPoolOutreachQueue)
      .set({
        status: "cancelled",
        cancelledAt: now,
        cancelReason: "consent_withdrawn",
      })
      .where(
        and(
          eq(talentPoolOutreachQueue.applicantId, input.applicantId),
          eq(talentPoolOutreachQueue.status, "queued"),
        ),
      )
      .returning({ id: talentPoolOutreachQueue.id });

    const cancelledOutreachIds = cancelledRows.map((r) => r.id);

    const eventId = `evt_${crypto.randomUUID()}`;
    const recordIds = {
      applicantId: input.applicantId,
      consentEventId,
      cancelledOutreachIds,
    };
    const payload = {
      eligible: false,
      suppressed: true,
      consentState: "withdrawn",
      privacyNoticeVersion: version,
      cancelledOutreachCount: cancelledOutreachIds.length,
    };

    await tx.insert(careersOutboxEvents).values({
      id: eventId,
      schemaVersion: CAREERS_EVENT_SCHEMA_VERSION,
      source: CAREERS_EVENT_SOURCE,
      type: "careers.talent_pool.consent_withdrawn",
      applicantId: input.applicantId,
      recordIdsJson: JSON.stringify(recordIds),
      sequence: updated.eligibilitySequence,
      occurredAt: now,
      payloadJson: JSON.stringify(payload),
    });

    return {
      ok: true as const,
      sequence: updated.eligibilitySequence,
      consent: resolveConsentState(updated),
      cancelledOutreachIds,
      event: {
        id: eventId,
        schemaVersion: CAREERS_EVENT_SCHEMA_VERSION,
        source: CAREERS_EVENT_SOURCE,
        type: "careers.talent_pool.consent_withdrawn",
        recordIds,
        sequence: updated.eligibilitySequence,
        occurredAt: now.toISOString(),
        payload,
      },
    };
  });
}
