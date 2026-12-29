import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ArrowUpRight, Files } from "lucide-react";
import { ApplicationConsent } from "@/components/application-consent";
import { isUnifiedRecruitmentEnabled } from "@/lib/p3-flags";
import { getRecruitmentApplicant } from "@/lib/unified-recruitment";
import { requireApplicant } from "@/lib/auth";
import { formatRoleLabel } from "@/lib/role-display";
import { db } from "@/lib/db";
import { applications, jobs } from "@/lib/db/schema";
import { statusLabels } from "@/lib/validation";
import { sentApplicantEmailsByApplication } from "@/lib/applicant-email-history";
import { ApplicantEmailHistory } from "@/components/applicant-email-history";

export const metadata = { title: "My applications" };

export default async function Page() {
  const applicant = await requireApplicant(false);
  const rows = await db()
    .select({
      id: applications.id,
      jobId: jobs.id,
      isActive: jobs.isActive,
      title: jobs.title,
      department: jobs.department,
      status: applications.status,
      intakeSource: applications.intakeSource,
      date: applications.submittedAt,
      note: applications.coverNote,
    })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .where(eq(applications.applicantId, applicant.id))
    .orderBy(desc(applications.submittedAt));
  const [emailsByApplication, record] = await Promise.all([
    sentApplicantEmailsByApplication(rows.map(({ id }) => id)),
    isUnifiedRecruitmentEnabled() && rows.length > 0
      ? getRecruitmentApplicant(applicant.id)
      : null,
  ]);
  const permissions = new Map(record?.applications.map(a => [a.applicationId, a.onboardingConsent] as const));
  const onboarding = record?.onboarding ?? null;
  const onboardingLabels: Record<string, string> = {
    onboarding_invited: "Invitation sent — check your email for your onboarding link",
    account_activated: "Account activated — finish onboarding steps inside ACES Workplace",
    contract_pending: "Agreement pending — sign your contract inside ACES Workplace",
    active_assigned: "Active — assigned to your project in ACES Workplace",
    awaiting_activation: "Awaiting final activation from the ACES team",
  };

  return (
    <>
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Applicant Portal</span>
          <h1>My applications</h1>
          <p>Track your application statuses, ACES Workplace onboarding, and emails from the recruitment team.</p>
        </div>
        <Link href="/careers" className="button secondary">
          Open roles <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
      <div className="stats-row">
        <div>
          <strong>{rows.length}</strong>
          <span>Total applications</span>
        </div>
        <div>
          <strong>{rows.filter((a) => a.status === "reviewing").length}</strong>
          <span>Under review</span>
        </div>
        <div>
          <strong>
            {rows.filter((a) => a.status === "shortlisted").length}
          </strong>
          <span>Shortlisted</span>
        </div>
      </div>
      {rows.length ? (
        <div className="application-list">
          {rows.map((a) => (
            <article key={a.id}>
              <div>
                <div className="role-department">
                  {formatRoleLabel(a.department)}
                </div>
                <h2>
                  {a.isActive ? (
                    <Link href={`/careers/jobs/${a.jobId}`}>{a.title}</Link>
                  ) : (
                    a.title
                  )}
                </h2>
                <p>
                  Applied{" "}
                  {a.date.toLocaleDateString("en-PH", {
                    dateStyle: "medium",
                    timeZone: "Asia/Manila",
                  })}
                </p>
                {a.note ? (
                  <details>
                    <summary>Your cover note</summary>
                    <p className="whitespace-pre-wrap">{a.note}</p>
                  </details>
                ) : null}
                {a.intakeSource !== "portal" && a.status === "shortlisted" && record && permissions.has(a.id) && (
                  <ApplicationConsent
                    key={permissions.get(a.id)}
                    applicationId={a.id}
                    status={permissions.get(a.id)!}
                    withdrawn={record.consent.state === "withdrawn"}
                  />
                )}
                {(a.status === "shortlisted" ||
                  a.status === "hired" ||
                  (onboarding && record?.applicationId === a.id)) && (
                  <div className="workplace-next-step">
                    <strong>ACES Workplace next step:</strong>{" "}
                    {onboarding && onboardingLabels[onboarding.status]
                      ? onboardingLabels[onboarding.status]
                      : a.status === "hired"
                        ? "You are hired — open ACES Workplace to complete onboarding and access your project."
                        : "You are shortlisted. Watch your email for an ACES Workplace onboarding invitation if selected for assignment."}
                    {onboarding?.targetProjectName ? (
                      <div className="text-xs text-muted mt-1">
                        Project: {onboarding.targetProjectName}
                        {onboarding.targetProjectRole ? ` · ${onboarding.targetProjectRole}` : ""}
                      </div>
                    ) : null}
                    <div>
                      <a
                        href="https://workplace.acesintelligence.xyz"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open ACES Workplace <ArrowUpRight size={14} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                )}
                <ApplicantEmailHistory emails={emailsByApplication.get(a.id)} />
              </div>
              <div className="flex items-center gap-4">
                <span className={`status-badge ${a.status}`}>
                  {statusLabels[a.status]}
                </span>
                {a.isActive ? (
                  <Link
                    className="app-open-link"
                    aria-label={`View ${a.title}`}
                    href={`/careers/jobs/${a.jobId}`}
                  >
                    <ArrowUpRight size={20} aria-hidden="true" />
                  </Link>
                ) : (
                  <span className="text-xs text-muted">Position closed</span>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-icon">
            <Files size={25} aria-hidden="true" />
          </div>
          <h3>No applications yet.</h3>
          <p>
            When you apply for a role, you’ll see it here along with its latest
            status.
          </p>
          <Link href="/careers" className="button">
            Open roles <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      )}
    </>
  );
}
