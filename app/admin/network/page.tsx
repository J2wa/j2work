import { desc } from "drizzle-orm";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { expired } from "@/lib/intake";
import { Network } from "@/components/network";
export default async function Page() {
  const admin = await requireAdmin();
  const [roles, saved, stats, lists] = await Promise.all([
    db()
      .select({
        id: jobs.id,
        title: jobs.title,
        isActive: jobs.isActive,
        form: jobs.intakeForm,
      })
      .from(jobs)
      .orderBy(desc(jobs.createdAt)),
    db().$client.execute({
      sql: "SELECT name,filters FROM recruitment_searches WHERE owner=? ORDER BY name",
      args: [admin.id],
    }),
    db().$client.execute(
      "SELECT job_id,status,count(*) n FROM applications GROUP BY job_id,status",
    ),
    db().$client.execute(
      "SELECT DISTINCT item FROM recruitment_actions WHERE kind='shortlist' ORDER BY item",
    ),
  ]);
  return (
    <div className="ac-intake">
      <span className="eyebrow">Recruitment</span>
      <h1>Talent directory</h1>
      <Network
        jobs={roles.map((j) => ({
          id: j.id,
          title: j.title,
          open: j.isActive && (!j.form || !expired(j.form)),
          target: j.form?.headcount || 0,
          counts: Object.fromEntries(
            stats.rows
              .filter((r) => r.job_id === j.id)
              .map((r) => [String(r.status), Number(r.n)]),
          ),
        }))}
        saved={saved.rows.map((r) => ({
          name: String(r.name),
          filters: JSON.parse(String(r.filters)),
        }))}
        lists={lists.rows.map((r) => String(r.item))}
      />
    </div>
  );
}
