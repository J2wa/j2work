import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { db } from "./db";
import { careersOutboxEvents, specialistProfiles, user } from "./db/schema";
import {
  CAREERS_EVENT_SCHEMA_VERSION,
  CAREERS_EVENT_SOURCE,
  type CareersVersionedEvent,
  type ResolvedConsent,
  parseStringListJson,
  resolveConsentState,
} from "./consent";

export type EligibilityReason =
  | "eligible"
  | "applicant_not_found"
  | "account_unavailable"
  | "email_unverified"
  | "consent_not_granted"
  | "legacy_consent_unconfirmed"
  | "consent_withdrawn"
  | "consent_outdated";

export interface WorkzoneEligibilityRecord {
  schemaVersion: "1.0";
  source: "aces-careers";
  applicantId: string;
  sequence: number;
  asOf: string;
  eligible: boolean;
  suppressed: boolean;
  eligibilityReason: EligibilityReason;
  verified: {
    email: boolean;
    emailVerifiedAt: string | null;
  };
  consent: ResolvedConsent;
  skills: string[];
  languages: string[];
  vetting: {
    primaryDomain: string | null;
    qualityTier: string;
    credentialVerified: boolean;
    podReady: boolean;
    calibrationScore: number | null;
  };
  timeZone: string | null;
  availableHoursPerWeek: number | null;
  lastConfirmedAt: string | null;
}

function buildRecord(
  applicant: typeof user.$inferSelect,
  specialist: typeof specialistProfiles.$inferSelect | undefined,
  asOf: Date,
): WorkzoneEligibilityRecord {
  const consent = resolveConsentState(applicant);
  let eligible = false;
  let suppressed = false;
  let reason: EligibilityReason = "consent_not_granted";

  if (applicant.banned) {
    suppressed = true;
    reason = "account_unavailable";
  } else if (consent.state === "withdrawn") {
    suppressed = true;
    reason = "consent_withdrawn";
  } else if (!applicant.emailVerified) {
    reason = "email_unverified";
  } else if (consent.state === "legacy_missing_version") {
    reason = "legacy_consent_unconfirmed";
  } else if (consent.state === "not_opted_in") {
    reason = "consent_not_granted";
  } else if (!consent.current) {
    reason = "consent_outdated";
  } else {
    eligible = true;
    reason = "eligible";
  }

  return {
    schemaVersion: "1.0",
    source: "aces-careers",
    applicantId: applicant.id,
    sequence: applicant.eligibilitySequence,
    asOf: asOf.toISOString(),
    eligible,
    suppressed,
    eligibilityReason: reason,
    verified: {
      email: applicant.emailVerified,
      emailVerifiedAt: applicant.emailVerifiedAt
        ? applicant.emailVerifiedAt.toISOString()
        : null,
    },
    consent,
    skills: parseStringListJson(applicant.skillsJson),
    languages: parseStringListJson(applicant.languagesJson),
    vetting: {
      primaryDomain: specialist?.primaryDomain ?? null,
      qualityTier: specialist?.qualityTier ?? "applicant",
      credentialVerified: specialist?.credentialVerified ?? false,
      podReady: specialist?.podReady ?? false,
      calibrationScore: specialist?.calibrationScore ?? null,
    },
    timeZone: applicant.timeZone || null,
    availableHoursPerWeek: applicant.availableHoursPerWeek ?? null,
    lastConfirmedAt: applicant.availabilityConfirmedAt
      ? applicant.availabilityConfirmedAt.toISOString()
      : null,
  };
}

/**
 * Returns minimal authorized eligibility for a single stable applicant ID.
 * Excludes private files (resumeUrl/resumeName), email, phone, cover notes,
 * reviewer notes, and applicant email history.
 */
export async function getApplicantEligibility(
  applicantId: string,
): Promise<WorkzoneEligibilityRecord | null> {
  const applicant = await db().query.user.findFirst({
    where: eq(user.id, applicantId),
  });
  if (!applicant) return null;

  const specialist = await db().query.specialistProfiles.findFirst({
    where: eq(specialistProfiles.applicantId, applicant.id),
  });
  return buildRecord(applicant, specialist, new Date());
}

/**
 * Batch lookup keyed strictly by stable applicant IDs. Missing IDs fail closed
 * with `eligible: false` and `eligibilityReason: "applicant_not_found"`.
 */
export async function getBatchApplicantEligibility(applicantIds: string[]) {
  const uniqueIds = [...new Set(applicantIds)].slice(0, 50);
  const asOf = new Date();
  if (!uniqueIds.length) return [];

  const [applicants, specialists] = await Promise.all([
    db().select().from(user).where(inArray(user.id, uniqueIds)),
    db()
      .select()
      .from(specialistProfiles)
      .where(inArray(specialistProfiles.applicantId, uniqueIds)),
  ]);

  const applicantMap = new Map(applicants.map((a) => [a.id, a]));
  const specialistMap = new Map(specialists.map((s) => [s.applicantId, s]));

  return uniqueIds.map((id): WorkzoneEligibilityRecord => {
    const found = applicantMap.get(id);
    if (!found) {
      return {
        schemaVersion: "1.0",
        source: "aces-careers",
        applicantId: id,
        sequence: 0,
        asOf: asOf.toISOString(),
        eligible: false,
        suppressed: false,
        eligibilityReason: "applicant_not_found",
        verified: { email: false, emailVerifiedAt: null },
        consent: {
          state: "not_opted_in",
          current: false,
          privacyNoticeVersion: null,
          decidedAt: null,
          withdrawnAt: null,
        },
        skills: [],
        languages: [],
        vetting: {
          primaryDomain: null,
          qualityTier: "applicant",
          credentialVerified: false,
          podReady: false,
          calibrationScore: null,
        },
        timeZone: null,
        availableHoursPerWeek: null,
        lastConfirmedAt: null,
      };
    }
    return buildRecord(found, specialistMap.get(id), asOf);
  });
}

export async function listCareersOutboxEvents(options: {
  applicantId?: string;
  afterSequence?: number;
  limit?: number;
}): Promise<CareersVersionedEvent[]> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);
  const where = and(
    options.applicantId
      ? eq(careersOutboxEvents.applicantId, options.applicantId)
      : undefined,
    options.afterSequence != null
      ? gt(careersOutboxEvents.sequence, options.afterSequence)
      : undefined,
  );

  const rows = await db()
    .select()
    .from(careersOutboxEvents)
    .where(where)
    .orderBy(asc(careersOutboxEvents.sequence), asc(careersOutboxEvents.occurredAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    schemaVersion: row.schemaVersion || CAREERS_EVENT_SCHEMA_VERSION,
    source: row.source || CAREERS_EVENT_SOURCE,
    type: row.type,
    recordIds: JSON.parse(row.recordIdsJson),
    sequence: row.sequence,
    occurredAt: row.occurredAt.toISOString(),
    payload: JSON.parse(row.payloadJson),
  }));
}
