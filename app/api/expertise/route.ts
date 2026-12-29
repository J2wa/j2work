import {
  parseInterestedRoles,
  serializeInterestedRoles,
} from "@/lib/role-catalog";
import { pathKeys, pathways } from "@/lib/intake";
import { NextRequest } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { user, careersOutboxEvents } from "@/lib/db/schema";
import { getSession } from "@/lib/auth";
import { sameOrigin, fail, serviceError } from "@/lib/http";
import { detailsSchema, clean, invalidDetails, splitTags } from "@/lib/intake";
import {
  resolveConsentState,
  serializeStringListJson,
  CAREERS_EVENT_SCHEMA_VERSION,
  CAREERS_EVENT_SOURCE,
} from "@/lib/consent";
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Sign in again.", 401);
    const id = session.user.id;
    const parsed = z
      .strictObject({
        sequence: z.number().int(),
        revision: z.string().max(64),
        details: detailsSchema,
      })
      .safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return fail("Select a pathway and check your entries.");
    const details = clean(parsed.data.details);
    const invalid = invalidDetails(details);
    if (invalid) return fail(invalid);
    const { skills, languages, hours, timezone, ...rest } = details.values;
    const result = await db().transaction(async (tx) => {
      const person = await tx.query.user.findFirst({
        where: and(eq(user.id, id), eq(user.banned, false)),
      });
      if (!person) return fail("Unavailable account.", 403);
      if (parsed.data.sequence !== person.eligibilitySequence)
        return fail("Your availability changed. Refresh before saving.", 409);
      const revision = crypto.randomUUID();
      const data = JSON.stringify({ paths: details.paths, values: rest });
      const saved = parsed.data.revision
        ? await tx.run(
            sql`UPDATE talent_cards SET details=${data},revision=${revision},verified_at=CASE WHEN json_extract(details,'$.values.credentials') IS json_extract(${data},'$.values.credentials') THEN verified_at END,verified_by=CASE WHEN json_extract(details,'$.values.credentials') IS json_extract(${data},'$.values.credentials') THEN verified_by END WHERE applicant=${id} AND revision=${parsed.data.revision}`,
          )
        : await tx.run(
            sql`INSERT INTO talent_cards(applicant,details,revision) VALUES(${id},${data},${revision}) ON CONFLICT DO NOTHING`,
          );
      if (!saved.rowsAffected)
        return fail(
          "Your profile changed in another window. Reload before saving.",
          409,
        );
      const now = new Date();
      const selectedRoles = parseInterestedRoles(person.interestedRoles).filter(
        (role) => !pathKeys.some((key) => pathways[key][0] === role),
      );
      const interestedRoles = serializeInterestedRoles([
        ...selectedRoles,
        ...details.paths.map((key) => pathways[key][0]),
      ]);
      const [updated] = await tx
        .update(user)
        .set({
          interestedRoles,
          skillsJson: serializeStringListJson(splitTags(skills || "")),
          languagesJson: serializeStringListJson(splitTags(languages || "")),
          timeZone: timezone || "",
          availableHoursPerWeek: hours ? Number(hours) : null,
          availabilityConfirmedAt: now,
          updatedAt: now,
          eligibilitySequence: sql`${user.eligibilitySequence}+1`,
        })
        .where(eq(user.id, id))
        .returning();
      const consent = resolveConsentState(updated);
      await tx
        .insert(careersOutboxEvents)
        .values({
          id: "evt_" + crypto.randomUUID(),
          schemaVersion: CAREERS_EVENT_SCHEMA_VERSION,
          source: CAREERS_EVENT_SOURCE,
          type: "careers.eligibility.updated",
          applicantId: id,
          recordIdsJson: JSON.stringify({ applicantId: id }),
          sequence: updated.eligibilitySequence,
          occurredAt: now,
          payloadJson: JSON.stringify({
            reason: "availability_updated",
            consentState: consent.state,
            eligible: updated.emailVerified && consent.current,
            suppressed: consent.state === "withdrawn",
          }),
        });
      return Response.json({ revision, sequence: updated.eligibilitySequence });
    });
    return result;
  } catch (e) {
    return serviceError(e);
  }
}
