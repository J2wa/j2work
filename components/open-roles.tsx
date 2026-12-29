import {expired} from "@/lib/intake";
import { desc, eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { applications, jobs } from "@/lib/db/schema";
import { JobBoard } from "./job-board";

export async function OpenRoles({ home = false }: { home?: boolean }) {
  const session = await getSession();
  // Both views filter the full set of openings. Keep long descriptions on the detail page.
  const [roles, submitted] = await Promise.all([
    db().query.jobs.findMany({
      columns: {
        id: true,
        title: true,
        intakeForm:true,
        department: true,
        location: true,
        remote: true,
        roleType: true,
        workSetting: true,
        summary: true,
        isUrgent: true,
        hourlyRatePhpCents: true,
        hourlyRatePhpMaxCents: true,
        hourlyRateUsdCents: true,
        hourlyRateUsdMaxCents: true,
        headerImageUrl: true,
        createdAt: true,
      },
      where: eq(jobs.isActive, true),
      orderBy: [desc(jobs.isUrgent), desc(jobs.createdAt)],
    }),
    session
      ? db()
          .select({ jobId: applications.jobId })
          .from(applications)
          .where(eq(applications.applicantId, session.user.id))
      : [],
  ]);
  return (
    <JobBoard
      home={home}
      jobs={roles.filter(j=>!j.intakeForm||!expired(j.intakeForm))}
      appliedIds={submitted.map((a) => a.jobId)}
      signedIn={Boolean(session)}
      resumeReady={Boolean(session?.user.resumeUrl)}
    />
  );
}
