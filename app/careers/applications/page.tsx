import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { ArrowUpRight, CalendarClock, CheckCircle2, FileText, Files } from "lucide-react";
import { ApplicationConsent } from "@/components/application-consent";
import { ApplicationMilestoneRail } from "@/components/application-milestone-rail";
import { Answers } from "@/components/intake-fields";
import { ApplicantEmailHistory } from "@/components/applicant-email-history";
import {
  describeApplicationStatus,
  describeWorkzoneTransition,
} from "@/lib/applicant-portal";
import { buildApplicationMilestones } from "@/lib/application-milestones";
import { sentApplicantEmailsByApplication } from "@/lib/applicant-email-history";
import { getActivityByApplications } from "@/lib/application-activity";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import { applications, jobs } from "@/lib/db/schema";
import { examNames, expired } from "@/lib/intake";
import { isUnifiedRecruitmentEnabled } from "@/lib/p3-flags";
import { formatRoleLabel } from "@/lib/role-display";
import { formatCleanLocation } from "@/lib/role-metadata";
import { talentCard } from "@/lib/talent-card";
import { getRecruitmentApplicant } from "@/lib/unified-recruitment";

export const metadata = { title: "My applications" };

function formatManilaDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ submitted?: string }>;
}) {
  const applicant = await requireApplicant(false);
  const params = await searchParams;
  const [rows, card] = await Promise.all([
    db()
      .select({
        id: applications.id,
        jobId: jobs.id,
        isActive: jobs.isActive,
        title: jobs.title,
        department: jobs.department,
        location: jobs.location,
        remote: jobs.remote,
        summary: jobs.summary,
        status: applications.status,
        intakeSource: applications.intakeSource,
        date: applications.submittedAt,
        note: applications.coverNote,
        resumeName: applications.resumeName,
        submittedAnswers: applications.submittedAnswers,
      })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .where(eq(applications.applicantId, applicant.id))
      .orderBy(desc(applications.submittedAt)),
    talentCard(applicant.id),
  ]);

  const appliedJobIds = new Set(rows.map((r) => r.jobId));
  const openInvitedIds = (card?.invited ?? []).filter(
    (jobId) => !appliedJobIds.has(jobId),
  );

  const [emailsByApplication, activityByApplication, record, invitedJobs] = await Promise.all([
    sentApplicantEmailsByApplication(rows.map(({ id }) => id)),
    getActivityByApplications(rows.map(({ id }) => id)),
    isUnifiedRecruitmentEnabled() && rows.length > 0
      ? getRecruitmentApplicant(applicant.id)
      : null,
    openInvitedIds.length > 0
      ? db()
          .select({
            id: jobs.id,
            title: jobs.title,
            intakeForm: jobs.intakeForm,
          })
          .from(jobs)
          .where(inArray(jobs.id, openInvitedIds))
      : Promise.resolve([]),
  ]);

  const activeInvitedJobs = invitedJobs.filter(
    (j) => !j.intakeForm || !expired(j.intakeForm),
  );
  const permissions = new Map(
    record?.applications.map(
      (a) => [a.applicationId, a.onboardingConsent] as const,
    ),
  );
  const onboarding = record?.onboarding ?? null;

  const submittedRow = params.submitted
    ? rows.find((a) => a.id === params.submitted)
    : undefined;

  const onboardingTransition = onboarding
    ? describeWorkzoneTransition(
        rows.find((r) => r.id === record?.applicationId)?.status ?? "shortlisted",
        {
          status: onboarding.status,
          targetProjectName: onboarding.targetProjectName,
          targetProjectRole: onboarding.targetProjectRole,
          updatedAt: onboarding.updatedAt,
        },
        applicant.email,
      )
    : null;

  const requestedAssessments = card?.assessments ?? [];

  const nextSteps: Array<{
    key: string;
    kind: string;
    title: string;
    detail: string;
    href: string;
    cta: string;
    external?: boolean;
  }> = [];

  if (
    onboardingTransition &&
    (onboardingTransition.state === "ready" ||
      onboardingTransition.state === "needs_help")
  ) {
    nextSteps.push({
      key: "workzone-onboarding",
      kind: onboardingTransition.state === "ready" ? "Onboarding" : "Needs help",
      title: onboardingTransition.title,
      detail: onboardingTransition.explanation,
      href:
        onboardingTransition.showAction && onboardingTransition.actionHref
          ? onboardingTransition.actionHref
          : onboardingTransition.helpHref || "mailto:careers@acesintelligence.xyz",
      cta:
        onboardingTransition.showAction && onboardingTransition.actionLabel
          ? onboardingTransition.actionLabel
          : "Contact recruitment",
      external: Boolean(onboardingTransition.showAction),
    });
  }

  for (const job of activeInvitedJobs) {
    nextSteps.push({
      key: `invite-${job.id}`,
      kind: "Recruiter invitation",
      title: job.title,
      detail: job.intakeForm?.deadline
        ? `Apply by ${job.intakeForm.deadline} (Manila time)`
        : "You were invited to apply for this project.",
      href: `/careers/jobs/${job.id}`,
      cta: "Open invitation",
    });
  }

  for (const domain of requestedAssessments) {
    nextSteps.push({
      key: `assessment-${domain}`,
      kind: "Requested assessment",
      title: `${examNames[domain]} assessment`,
      detail: "Requested by ACES recruitment inside your account.",
      href: `/calibration?domain=${encodeURIComponent(domain)}`,
      cta: "Open assessment",
    });
  }

  return (
    <>
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Applicant portal</span>
          <h1>My applications</h1>
          <p>
            Follow your next steps, submitted materials, recruiter messages, and
            ACES Workzone status in one place.
          </p>
        </div>
        <Link href="/careers" className="button secondary">
          Open roles <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>

      {submittedRow ? (
        <div className="panel application-receipt-banner mb-6" role="status">
          <div className="application-receipt-head">
            <CheckCircle2 size={24} className="text-success" aria-hidden="true" />
            <div>
              <h2>Application receipt</h2>
              <p className="text-muted">
                <strong>{submittedRow.title}</strong> · Submitted{" "}
                {formatManilaDateTime(submittedRow.date.toISOString())} (Manila
                time) · {submittedRow.resumeName || "No résumé attached"}
              </p>
            </div>
          </div>
          <a
            href={`#app-${encodeURIComponent(submittedRow.id)}`}
            className="text-link"
          >
            Jump to record
          </a>
        </div>
      ) : null}

      {/* Next steps ABOVE summary counts */}
      <section className="panel mb-6 next-steps-panel" aria-labelledby="next-steps-heading">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 id="next-steps-heading">Next steps</h2>
          <span className="status-badge">
            {nextSteps.length === 0
              ? "All caught up"
              : `${nextSteps.length} ${nextSteps.length === 1 ? "item" : "items"}`}
          </span>
        </div>
        {nextSteps.length > 0 ? (
          <ul className="next-steps-list">
            {nextSteps.map((step) => (
              <li key={step.key} className="next-step-item">
                <div>
                  <span className="eyebrow">{step.kind}</span>
                  <h3>{step.title}</h3>
                  <p className="text-sm text-muted">{step.detail}</p>
                </div>
                {step.external ? (
                  <a
                    href={step.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="button small"
                  >
                    {step.cta} <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                ) : (
                  <Link href={step.href} className="button small">
                    {step.cta} <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted m-0">
            No pending invitations, requested assessments, or onboarding steps
            right now.{" "}
            <Link href="/careers/expertise" className="text-link inline">
              View recommended projects
            </Link>{" "}
            separately inside your expertise profile.
          </p>
        )}
      </section>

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
          {rows.map((a) => {
            const emails = emailsByApplication.get(a.id) ?? [];
            const latestEmailAt =
              emails[0]?.sentAt instanceof Date
                ? emails[0].sentAt.toISOString()
                : typeof emails[0]?.sentAt === "string"
                  ? emails[0].sentAt
                  : null;
            const appOnboarding =
              onboarding && record?.applicationId === a.id
                ? {
                    status: onboarding.status,
                    targetProjectName: onboarding.targetProjectName,
                    targetProjectRole: onboarding.targetProjectRole,
                    updatedAt: onboarding.updatedAt,
                  }
                : null;
            const described = describeApplicationStatus(
              a.status,
              a.date.toISOString(),
              appOnboarding,
              latestEmailAt,
              activityByApplication.get(a.id),
            );
            const workzone = describeWorkzoneTransition(
              a.status,
              appOnboarding,
              applicant.email,
            );

            return (
              <article
                key={a.id}
                id={`app-${a.id}`}
                className="application-record application-record-expanded"
                data-highlighted={submittedRow?.id === a.id ? "true" : undefined}
              >
                <div className="application-record-main">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="role-department">
                        {formatRoleLabel(a.department)}
                        {!a.isActive ? " · Position closed" : ""}
                      </div>
                      <h2>
                        {a.isActive ? (
                          <Link href={`/careers/jobs/${a.jobId}`}>{a.title}</Link>
                        ) : (
                          a.title
                        )}
                      </h2>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`status-badge ${a.status}`}>
                        {described.label}
                      </span>
                      {a.isActive ? (
                        <Link
                          className="app-open-link"
                          aria-label={`View ${a.title}`}
                          href={`/careers/jobs/${a.jobId}`}
                        >
                          <ArrowUpRight size={20} aria-hidden="true" />
                        </Link>
                      ) : null}
                    </div>
                  </div>

                  {!a.isActive ? (
                    <p className="text-sm text-muted">
                      {formatCleanLocation(a.location, a.remote)} — {a.summary}
                    </p>
                  ) : null}

                  <ApplicationMilestoneRail
                    steps={buildApplicationMilestones({
                      status: a.status,
                      submittedAtIso: a.date.toISOString(),
                      onboarding: appOnboarding,
                      timeline: described.timeline,
                    })}
                  />

                  <div className="application-status-summary">
                    <p className="m-0">{described.explanation}</p>
                    <p className="text-sm text-muted m-0">
                      <strong>Last recorded:</strong>{" "}
                      {formatManilaDateTime(described.latestDateIso)} (Manila
                      time) · <strong>Next action:</strong>{" "}
                      {described.whoActsNext}
                    </p>
                  </div>

                  <p className="application-attached-file">
                    <FileText size={14} aria-hidden="true" />
                    <span>{a.resumeName || "No résumé attached"}</span>
                  </p>

                  {described.timeline.length > 0 ? (
                    <details className="application-details-block">
                      <summary>
                        <CalendarClock size={14} aria-hidden="true" /> Recorded
                        timeline ({described.timeline.length})
                      </summary>
                      <ol className="recorded-timeline">
                        {described.timeline.map((event, idx) => (
                          <li key={`${event.label}-${idx}`}>
                            <strong>{event.label}</strong>
                            <span>{formatManilaDateTime(event.dateIso)}</span>
                          </li>
                        ))}
                      </ol>
                    </details>
                  ) : null}

                  {a.submittedAnswers ? (
                    <details className="application-details-block">
                      <summary>Your submitted answers</summary>
                      <Answers snapshot={a.submittedAnswers} />
                    </details>
                  ) : null}

                  {a.note ? (
                    <details className="application-details-block">
                      <summary>Your cover note</summary>
                      <p className="whitespace-pre-wrap">{a.note}</p>
                    </details>
                  ) : null}

                  {a.intakeSource !== "portal" &&
                    a.status === "shortlisted" &&
                    record &&
                    permissions.has(a.id) && (
                      <ApplicationConsent
                        key={permissions.get(a.id)}
                        applicationId={a.id}
                        status={permissions.get(a.id)!}
                        withdrawn={record.consent.state === "withdrawn"}
                      />
                    )}

                  {workzone.state !== "none" && (
                    <div
                      className="workplace-next-step workzone-transition-card"
                      data-state={workzone.state}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong>{workzone.title}</strong>
                        <span
                          className={`status-badge ${
                            workzone.state === "completed" ||
                            workzone.state === "ready"
                              ? "shortlisted"
                              : workzone.state === "needs_help"
                                ? "failed"
                                : "reviewing"
                          }`}
                        >
                          {workzone.badgeLabel}
                        </span>
                      </div>
                      <p className="text-sm m-0 mt-1">{workzone.explanation}</p>
                      <p className="text-xs text-muted m-0 mt-1">
                        {workzone.accountNote} {workzone.nextScreenNote}
                      </p>
                      {workzone.showAction && workzone.actionHref ? (
                        <div className="mt-2">
                          <a
                            href={workzone.actionHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="button small"
                          >
                            {workzone.actionLabel}{" "}
                            <ArrowUpRight size={14} aria-hidden="true" />
                          </a>
                        </div>
                      ) : workzone.helpHref ? (
                        <div className="mt-2">
                          <a href={workzone.helpHref} className="text-link">
                            Contact ACES recruitment for help{" "}
                            <ArrowUpRight size={14} aria-hidden="true" />
                          </a>
                        </div>
                      ) : null}
                    </div>
                  )}

                  <ApplicantEmailHistory emails={emails} />
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-icon">
            <Files size={25} aria-hidden="true" />
          </div>
          <h3>No applications yet.</h3>
          <p>
            When you apply for a role, you’ll see your receipt, status updates,
            and messages from recruitment here.
          </p>
          <Link href="/careers" className="button">
            Open roles <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      )}
    </>
  );
}
