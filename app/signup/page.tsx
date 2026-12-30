import { and, eq } from "drizzle-orm";
import { SetupNotice } from "@/components/setup-notice";
import { AuthShell } from "@/components/auth-shell";
import { SignupForm } from "@/components/signup-form";
import { TalentPoolEntry } from "@/components/talent-pool-entry";
import { db } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { safeReturnPath } from "@/lib/return-path";

export const metadata = { title: "Create profile" };
export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string | string[];
    source?: string | string[];
    intent?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const next = safeReturnPath(params.next);
  const rawSource = Array.isArray(params.source)
    ? params.source[0]
    : params.source;
  const rawIntent = Array.isArray(params.intent)
    ? params.intent[0]
    : params.intent;
  const talentPoolIntent =
    rawSource === "workzone" || rawIntent === "talent-pool";
  const jobId = next?.match(/^\/careers\/jobs\/([^/?#]+)/)?.[1];
  const targetJob =
    process.env.TURSO_DATABASE_URL && jobId
      ? await db().query.jobs.findFirst({
          columns: { id: true, title: true, intakeForm: true },
          where: and(eq(jobs.isActive, true), eq(jobs.id, jobId)),
        })
      : undefined;

  return (
    <AuthShell wide>
      {process.env.TURSO_DATABASE_URL ? (
        talentPoolIntent && !targetJob ? (
          <TalentPoolEntry next={next} job={targetJob} />
        ) : (
          <SignupForm
            next={next}
            job={targetJob}
            talentPoolIntent={talentPoolIntent}
          />
        )
      ) : (
        <SetupNotice />
      )}
    </AuthShell>
  );
}
