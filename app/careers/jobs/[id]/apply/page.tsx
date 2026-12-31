import { verificationBlock } from "@/lib/verification/application";
import { requirement } from "@/lib/linguists/store";
import { eq, and } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { jobs, applications } from "@/lib/db/schema";
import { talentCard } from "@/lib/talent-card";
import { expired } from "@/lib/intake";
import { isSupplierOpportunity } from "@/lib/role-metadata";
import { IntakeWizard } from "@/components/intake-wizard";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  if (!session)
    redirect(
      "/login?next=" + encodeURIComponent("/careers/jobs/" + id + "/apply"),
    );
  const uid = session.user.id;
  const [job, card, existing] = await Promise.all([
    db().query.jobs.findFirst({
      where: and(eq(jobs.id, id), eq(jobs.isActive, true)),
    }),
    talentCard(uid),
    db().query.applications.findFirst({
      where: and(eq(applications.jobId, id), eq(applications.applicantId, uid)),
    }),
  ]);
  if (!job || !card) return notFound();
  if (existing)
    redirect(`/careers/applications#app-${encodeURIComponent(existing.id)}`);
  if (await verificationBlock(db(), job.id, uid))
    redirect(`/careers/jobs/${job.id}#apply-panel`);
  if ((await db().all(requirement(id,uid)))[0]) redirect("/careers/jobs/" + id);
  if (!job.intakeForm || expired(job.intakeForm))
    redirect("/careers/jobs/" + id);
  const supplier = isSupplierOpportunity(job);
  return (
    <div className="ac-page">
      <span className="eyebrow">
        {supplier ? "Partner inquiry" : "Project application"}
      </span>
      <h1>{job.title}</h1>
      <IntakeWizard
        id={uid}
        card={card}
        jobId={id}
        spec={job.intakeForm}
        isSupplier={supplier}
      />
    </div>
  );
}
