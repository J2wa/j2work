import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { pilot } from "@/lib/p5-local";
import { recruiter } from "@/lib/p5-bench";
import { contact, parseContacts, insertContacts, listContacts } from "@/lib/recruiter-contacts";
import { isUnifiedRecruitmentEnabled } from "@/lib/p3-flags";
import { loadSavedWorkzoneAccountStatuses } from "@/lib/workzone-account-detection";
import { Contacts } from "./contacts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recruiter contacts" };

async function authorize() {
  const actor = await requireAdmin();
  if (!pilot() || !(await recruiter(actor.id))) notFound();
  return actor.id;
}

async function importContacts(_: string, form: FormData): Promise<string> {
  "use server";
  const actor = await authorize();
  const input = form.get("records");
  if (typeof input !== "string" || form.get("confirmed") !== "yes")
    return "Confirm the import first.";
  let rows;
  try {
    rows = parseContacts(input);
  } catch {
    return "Check the format, email addresses, links and duplicate rows. No contacts added.";
  }
  let added;
  try {
    const result = await db().$client.execute({
      sql: insertContacts, args: [actor, Date.now(), JSON.stringify(rows)],
    });
    added = result.rowsAffected;
  } catch {
    return "Import could not be verified. Refresh to check saved contacts.";
  }
  revalidatePath("/admin/contacts");
  return added + " added · " + (rows.length - added) + " already on file · No invitations sent.";
}

export default async function Page() {
  await authorize();
  const result = await db().$client.execute(listContacts);
  const rows = result.rows.map(r => contact.parse(JSON.parse(String(r.profile))));
  const workzoneDetectionEnabled = isUnifiedRecruitmentEnabled();
  const savedWorkzone =
    workzoneDetectionEnabled && rows.length > 0
      ? await loadSavedWorkzoneAccountStatuses(
          rows.map((r) => ({ key: r.email, email: r.email })),
        ).catch(() => ({ itemsByKey: {}, latestCheckedAt: null }))
      : { itemsByKey: {}, latestCheckedAt: null };
  return (
    <Contacts
      rows={rows}
      save={importContacts}
      workzoneDetectionEnabled={workzoneDetectionEnabled}
      initialWorkzoneDetection={savedWorkzone.itemsByKey}
      initialWorkzoneCheckedAt={savedWorkzone.latestCheckedAt}
    />
  );
}
