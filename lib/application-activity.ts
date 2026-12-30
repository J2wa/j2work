import { asc, inArray } from "drizzle-orm";
import { db } from "./db";
import { applicationActivityEvents } from "./db/schema";

export interface ActivityEventItem {
  label: string;
  dateIso: string;
}

export async function recordApplicationActivity(input: {
  applicationId: string;
  eventType: string;
  label: string;
  actorRole: "applicant" | "recruiter" | "system";
}): Promise<void> {
  try {
    await db().insert(applicationActivityEvents).values({
      id: `act_${crypto.randomUUID()}`,
      applicationId: input.applicationId,
      eventType: input.eventType.slice(0, 64),
      label: input.label.slice(0, 200),
      actorRole: input.actorRole,
      createdAt: new Date(),
    });
  } catch {
    // Non-blocking audit trail write: never interrupt application mutations.
  }
}

export async function getActivityByApplications(
  applicationIds: string[],
): Promise<Map<string, ActivityEventItem[]>> {
  const result = new Map<string, ActivityEventItem[]>();
  if (!applicationIds.length) return result;
  try {
    const rows = await db()
      .select({
        applicationId: applicationActivityEvents.applicationId,
        label: applicationActivityEvents.label,
        createdAt: applicationActivityEvents.createdAt,
      })
      .from(applicationActivityEvents)
      .where(inArray(applicationActivityEvents.applicationId, applicationIds))
      .orderBy(asc(applicationActivityEvents.createdAt));

    for (const row of rows) {
      const list = result.get(row.applicationId) ?? [];
      list.push({
        label: row.label,
        dateIso: row.createdAt.toISOString(),
      });
      result.set(row.applicationId, list);
    }
  } catch {
    // Return empty map if activity table is unavailable in legacy test DBs.
  }
  return result;
}
