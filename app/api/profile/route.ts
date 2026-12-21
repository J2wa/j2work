import { NextRequest } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { careersOutboxEvents, user } from "@/lib/db/schema";
import { profileSchema } from "@/lib/validation";
import { parseInterestedRoles, serializeInterestedRoles } from "@/lib/role-catalog";
import { sameOrigin, fail, serviceError } from "@/lib/http";
import {
  CAREERS_EVENT_SCHEMA_VERSION,
  CAREERS_EVENT_SOURCE,
  CURRENT_PRIVACY_NOTICE_VERSION,
  parseStringListJson,
  recordTalentPoolOptIn,
  resolveConsentState,
  serializeStringListJson,
  withdrawTalentPoolConsent,
} from "@/lib/consent";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);
    const applicant = await db().query.user.findFirst({
      where: eq(user.id, session.user.id),
    });
    if (!applicant || applicant.banned) {
      return fail("Account access is unavailable.", 403);
    }
    return Response.json({
      id: applicant.id,
      name: applicant.name,
      email: applicant.email,
      emailVerified: applicant.emailVerified,
      emailVerifiedAt: applicant.emailVerifiedAt
        ? applicant.emailVerifiedAt.toISOString()
        : null,
      phone: applicant.phone,
      preferredWorkSetting: applicant.preferredWorkSetting,
      referredBy: applicant.referredBy,
      interestedRoles: parseInterestedRoles(applicant.interestedRoles),
      skills: parseStringListJson(applicant.skillsJson),
      languages: parseStringListJson(applicant.languagesJson),
      timeZone: applicant.timeZone,
      availableHoursPerWeek: applicant.availableHoursPerWeek,
      availabilityConfirmedAt: applicant.availabilityConfirmedAt
        ? applicant.availabilityConfirmedAt.toISOString()
        : null,
      talentPoolOptIn: applicant.talentPoolOptIn,
      consent: resolveConsentState(applicant),
      currentPrivacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
      resumeName: applicant.resumeName,
      eligibilitySequence: applicant.eligibilitySequence,
    });
  } catch (error) {
    return serviceError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return fail("Invalid profile payload.", 400);
    }

    // Explicitly block cross-applicant edit attempts (e.g. C2 targeting C1's ID).
    const bodyRecord = rawBody as Record<string, unknown>;
    for (const key of ["applicantId", "userId", "id"] as const) {
      if (
        typeof bodyRecord[key] === "string" &&
        bodyRecord[key] !== session.user.id
      ) {
        return fail("You can only edit your own profile.", 403);
      }
    }

    const parsed = profileSchema.safeParse(rawBody);
    if (!parsed.success) return fail(parsed.error.issues[0].message);

    const current = await db().query.user.findFirst({
      where: eq(user.id, session.user.id),
    });
    if (!current || current.banned) {
      return fail("Account access is unavailable.", 403);
    }

    const {
      interestedRoles,
      skills,
      languages,
      timeZone,
      availableHoursPerWeek,
      confirmAvailability,
      privacyNoticeVersion,
      talentPoolOptIn,
      ...rest
    } = parsed.data;

    const now = new Date();
    const availabilityChanged =
      skills !== undefined ||
      languages !== undefined ||
      timeZone !== undefined ||
      availableHoursPerWeek !== undefined ||
      confirmAvailability === true;

    const updateSet: Record<string, unknown> = {
      ...rest,
      interestedRoles: serializeInterestedRoles(interestedRoles),
      updatedAt: now,
    };

    if (skills !== undefined) {
      updateSet.skillsJson = serializeStringListJson(skills);
    }
    if (languages !== undefined) {
      updateSet.languagesJson = serializeStringListJson(languages);
    }
    if (timeZone !== undefined) {
      updateSet.timeZone = timeZone;
    }
    if (availableHoursPerWeek !== undefined) {
      updateSet.availableHoursPerWeek = availableHoursPerWeek;
    }
    if (availabilityChanged) {
      updateSet.availabilityConfirmedAt = now;
      updateSet.eligibilitySequence = sql`${user.eligibilitySequence} + 1`;
    }

    // Handle legacy boolean field without turning legacy/missing consent into
    // versioned new consent unless the current privacy notice version is passed.
    if (talentPoolOptIn === false && current.talentPoolConsentStatus !== "opted_in") {
      updateSet.talentPoolOptIn = false;
    } else if (talentPoolOptIn === true && !privacyNoticeVersion) {
      // Preserve existing backward-compatible boolean for legacy clients,
      // while NEVER promoting legacy/missing records to versioned consent.
      updateSet.talentPoolOptIn = true;
    }

    const [updated] = await db()
      .update(user)
      .set(updateSet)
      .where(eq(user.id, session.user.id))
      .returning();

    if (availabilityChanged && updated) {
      const consent = resolveConsentState(updated);
      await db().insert(careersOutboxEvents).values({
        id: `evt_${crypto.randomUUID()}`,
        schemaVersion: CAREERS_EVENT_SCHEMA_VERSION,
        source: CAREERS_EVENT_SOURCE,
        type: "careers.eligibility.updated",
        applicantId: session.user.id,
        recordIdsJson: JSON.stringify({ applicantId: session.user.id }),
        sequence: updated.eligibilitySequence,
        occurredAt: now,
        payloadJson: JSON.stringify({
          reason: "availability_updated",
          consentState: consent.state,
          eligible:
            updated.emailVerified === true &&
            consent.state === "opted_in" &&
            consent.current,
          suppressed: consent.state === "withdrawn",
        }),
      });
    }

    // Explicit versioned consent opt-in.
    if (talentPoolOptIn === true && privacyNoticeVersion) {
      const consentResult = await recordTalentPoolOptIn({
        applicantId: session.user.id,
        privacyNoticeVersion,
        source: "profile",
      });
      if (!consentResult.ok) {
        return fail(consentResult.error, consentResult.status);
      }
      return Response.json({
        ok: true,
        consent: consentResult.consent,
        eligibilitySequence: consentResult.sequence,
      });
    }

    // Withdrawal from previously active consent cancels queued pool outreach
    // and emits a minimal versioned withdrawal event.
    if (
      talentPoolOptIn === false &&
      (current.talentPoolConsentStatus === "opted_in" || current.talentPoolOptIn)
    ) {
      const withdrawn = await withdrawTalentPoolConsent({
        applicantId: session.user.id,
        source: "profile",
      });
      if (!withdrawn.ok) {
        return fail(withdrawn.error, withdrawn.status);
      }
      return Response.json({
        ok: true,
        consent: withdrawn.consent,
        cancelledOutreachCount: withdrawn.cancelledOutreachIds.length,
        eligibilitySequence: withdrawn.sequence,
      });
    }

    return Response.json({
      ok: true,
      consent: updated ? resolveConsentState(updated) : undefined,
      eligibilitySequence: updated?.eligibilitySequence,
    });
  } catch (error) {
    return serviceError(error);
  }
}
