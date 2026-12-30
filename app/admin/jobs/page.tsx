import { desc } from "drizzle-orm";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { JobManagement } from "@/components/admin-jobs";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const templates = (
    await db().$client.execute(
      "SELECT name,form FROM intake_templates ORDER BY name",
    )
  ).rows.map((r) => ({
    name: String(r.name),
    form: JSON.parse(String(r.form)),
  }));
  const rows = await db().select().from(jobs).orderBy(desc(jobs.createdAt));
  return (
    <>
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Recruitment</span>
          <h1>Jobs</h1>
          <p>
            Create opportunities and control which jobs appear on the careers
            page.
          </p>
        </div>
      </div>
      <JobManagement
        templates={templates}
        jobs={rows}
        initialCreate={params.create === "1"}
      />
    </>
  );
}
