import { and, desc, inArray, isNotNull } from "drizzle-orm";
import { db } from "./db";
import { applicantEmailHistory } from "./db/schema";

export async function sentApplicantEmailsByApplication(
  applicationIds: string[],
) {
  const grouped = new Map<string, SentApplicantEmail[]>();
  if (!applicationIds.length) return grouped;
  const history = applicantEmailHistory;
  const rows = await db()
    .select({
      id: history.id,
      applicationId: history.applicationId,
      status: history.status,
      subject: history.subject,
      sentAt: history.sentAt,
    })
    .from(history)
    .where(
      and(
        inArray(history.applicationId, applicationIds),
        isNotNull(history.sentAt),
      ),
    )
    .orderBy(desc(history.sentAt), desc(history.id));

  for (const { applicationId, ...email } of rows) {
    if (!email.sentAt) continue;
    const messages = grouped.get(applicationId) ?? [];
    messages.push({ ...email, sentAt: email.sentAt });
    grouped.set(applicationId, messages);
  }
  return grouped;
}

export type SentApplicantEmail = Pick<
  typeof applicantEmailHistory.$inferSelect,
  "id" | "status" | "subject"
> & { sentAt: Date };
