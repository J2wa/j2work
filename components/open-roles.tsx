import { expired } from "@/lib/intake";
import { and, desc, eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { applications, calibrationAttempts, jobs } from "@/lib/db/schema";
import { JobBoard } from "./job-board";

export async function OpenRoles({
  home = false,
  theme = "light",
}: {
  home?: boolean;
  theme?: "light" | "dark";
}) {
  const session = await getSession();
  const uid = session?.user.id;
  // Both views filter the full set of openings. Keep long descriptions on the detail page.
  const [roles, submitted, passedRows, cardResult] = await Promise.all([
    db().query.jobs.findMany({
      columns: {
        id: true,
        title: true,
        intakeForm: true,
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
        opportunityType: true,
        payUnit: true,
        paySummaryNote: true,
        eligibleCountry: true,
        languagesText: true,
        headerImageUrl: true,
        createdAt: true,
      },
      where: eq(jobs.isActive, true),
      orderBy: [desc(jobs.isUrgent), desc(jobs.createdAt)],
    }),
    uid
      ? db()
          .select({ id: applications.id, jobId: applications.jobId })
          .from(applications)
          .where(eq(applications.applicantId, uid))
      : [],
    uid
      ? db()
          .selectDistinct({ domain: calibrationAttempts.domain })
          .from(calibrationAttempts)
          .where(
            and(
              eq(calibrationAttempts.applicantId, uid),
              eq(calibrationAttempts.status, "passed"),
            ),
          )
      : [],
    uid
      ? db()
          .$client.execute({
            sql: "SELECT revision FROM talent_cards WHERE applicant = ?",
            args: [uid],
          })
          .catch(() => ({ rows: [] }))
      : Promise.resolve({ rows: [] }),
  ]);

  const appliedByJobId = Object.fromEntries(
    submitted.map((a) => [a.jobId, a.id]),
  );
  const cardRevision = String(cardResult.rows[0]?.revision ?? "");

  return (
    <JobBoard
      home={home}
      theme={theme}
      jobs={roles.filter((j) => !j.intakeForm || !expired(j.intakeForm))}
      appliedIds={submitted.map((a) => a.jobId)}
      appliedByJobId={appliedByJobId}
      passedDomains={passedRows.map((row) => row.domain)}
      cardRevision={cardRevision}
      userId={uid ?? null}
      signedIn={Boolean(session)}
      resumeReady={Boolean(session?.user.resumeUrl)}
      resumeName={session?.user.resumeName || "Your saved résumé"}
    />
  );
}
