import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { isRecruiterResolutionEnabled } from "@/lib/p3-flags";
import { listEmailedApplicationIntakes } from "@/lib/recruiter-resolution";
import { AdminIntakeClient } from "@/components/admin-intake-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Emailed application intake" };

export default async function Page() {
  if (!isRecruiterResolutionEnabled()) notFound();
  await requireAdmin();
  const [items, jobRows] = await Promise.all([
    listEmailedApplicationIntakes(50),
    db().select({ id: jobs.id, title: jobs.title }).from(jobs),
  ]);
  return <AdminIntakeClient initialItems={items} jobs={jobRows} />;
}
