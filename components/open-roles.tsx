import { expired } from "@/lib/intake";
import { desc, eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { applications, jobs } from "@/lib/db/schema";
import { talentCard, recommendations } from "@/lib/talent-card";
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
  const [roles, submitted, card] = await Promise.all([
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
    uid ? talentCard(uid).catch(() => null) : null,
  ]);

  const appliedByJobId = Object.fromEntries(
    submitted.map((a) => [a.jobId, a.id]),
  );
  const cardRevision = card?.revision ?? "";
  const open = roles.filter((j) => !j.intakeForm || !expired(j.intakeForm));
  const recommendedIds = card
    ? recommendations(card, open, Object.keys(appliedByJobId)).map((r) => r.id)
    : [];

  return (
    <JobBoard
      home={home}
      theme={theme}
      jobs={open}
      recommendedIds={recommendedIds}
      appliedIds={submitted.map((a) => a.jobId)}
      appliedByJobId={appliedByJobId}
      passedDomains={card?.passed ?? []}
      cardRevision={cardRevision}
      userId={uid ?? null}
      signedIn={Boolean(session)}
      resumeReady={Boolean(session?.user.resumeUrl)}
      resumeName={session?.user.resumeName || "Your saved résumé"}
    />
  );
}
