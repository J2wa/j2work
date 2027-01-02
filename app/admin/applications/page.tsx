import { and, desc, eq, like, or, count } from "drizzle-orm";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { applications, jobs, user, applicationEmails } from "@/lib/db/schema";
import { applicantEmailConfiguration } from "@/lib/email";
import { applicationStatuses, statusLabels } from "@/lib/validation";
import { sentApplicantEmailsByApplication } from "@/lib/applicant-email-history";
import { getActivityByApplications } from "@/lib/application-activity";
import { submittedResumeExtension } from "@/lib/resume";
import { isUnifiedRecruitmentEnabled } from "@/lib/p3-flags";
import { getOnboardingSyncMap } from "@/lib/unified-recruitment";
import { loadSavedWorkzoneAccountStatuses } from "@/lib/workzone-account-detection";
import {
  AdminApplicationsBoard,
  type AdminApplicationRow,
} from "@/components/admin-applications-board";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    page?: string;
    id?: string;
  }>;
}) {
  await requireAdmin();
  const careersEmailConfig = applicantEmailConfiguration();
  const aiDraftAvailable = Boolean(process.env.GEMINI_API_KEY?.trim());
  const params = await searchParams;
  const q = (params.q || "").slice(0, 120);
  const status = applicationStatuses.find((s) => s === params.status);
  const page = Math.max(
    1,
    Math.min(100000, Number.parseInt(params.page || "1") || 1),
  );
  const where = and(
    status ? eq(applications.status, status) : undefined,
    params.id ? eq(applications.id, params.id) : undefined,
    q
      ? or(
          like(user.name, `%${q}%`),
          like(user.email, `%${q}%`),
          like(jobs.title, `%${q}%`),
        )
      : undefined,
  );
  const unifiedRecruitmentEnabled = isUnifiedRecruitmentEnabled();
  const [rows, total] = await Promise.all([
    db()
      .select({
        id: applications.id,
        applicantId: applications.applicantId,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        phone: user.phone,
        title: jobs.title,
        resumeUrl: applications.resumeUrl,
        snapshot:applications.submittedAnswers,
        submittedAt: applications.submittedAt,
        status: applications.status,
        intakeSource: applications.intakeSource,
        note: applications.coverNote,
        delivery: applicationEmails.state,
        emailError: applicationEmails.errorCode,
      })
      .from(applications)
      .innerJoin(user, eq(user.id, applications.applicantId))
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .leftJoin(
        applicationEmails,
        eq(applicationEmails.applicationId, applications.id),
      )
      .where(where)
      .orderBy(desc(applications.submittedAt), applications.id)
      .limit(25)
      .offset((page - 1) * 25),
    db()
      .select({ total: count() })
      .from(applications)
      .innerJoin(user, eq(user.id, applications.applicantId))
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .where(where),
  ]);
  const [emailsByApplication, activityByApplication, onboardingByApplicant] =
    await Promise.all([
      sentApplicantEmailsByApplication(rows.map(({ id }) => id)),
      getActivityByApplications(rows.map(({ id }) => id)),
      unifiedRecruitmentEnabled
        ? getOnboardingSyncMap(rows.map(({ applicantId }) => applicantId)).catch(
            () => new Map(),
          )
        : Promise.resolve(new Map()),
    ]);
  const boardRows: AdminApplicationRow[] = rows.map((a) => ({
    id: a.id,
    applicantId: a.applicantId,
    name: a.name,
    email: a.email,
    emailVerified: Boolean(a.emailVerified),
    phone: a.phone,
    title: a.title,
    resumeExt: a.resumeUrl?submittedResumeExtension(a.resumeUrl):"",
    snapshot:a.snapshot,
    submittedAtLabel: a.submittedAt.toLocaleString("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Manila",
    }),
    status: a.status,
    portalApplication: a.intakeSource === "portal",
    note: a.note,
    delivery: a.delivery,
    emailError: a.emailError,
    onboardingStatus: onboardingByApplicant.get(a.applicantId)?.status ?? null,
    onboardingProjectName:
      onboardingByApplicant.get(a.applicantId)?.targetProjectName ?? null,
    emails: emailsByApplication.get(a.id) ?? [],
    activity: activityByApplication.get(a.id) ?? [],
  }));
  const savedWorkzone =
    unifiedRecruitmentEnabled && boardRows.length > 0
      ? await loadSavedWorkzoneAccountStatuses(
          boardRows.map((r) => ({
            key: r.id,
            applicantId: r.applicantId,
            email: r.email,
          })),
        ).catch(() => ({ itemsByKey: {}, latestCheckedAt: null }))
      : { itemsByKey: {}, latestCheckedAt: null };
  const pageUrl = (n: number) =>
    `/admin/applications?${new URLSearchParams({ q, status: status || "", page: String(n), ...(params.id ? { id: params.id } : {}) })}`;
  return (
    <>
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Recruitment</span>
          <h1>Applications</h1>
          <p>
            {total[0].total} matching applications · Dates shown in Manila time
          </p>
        </div>
      </div>
      <form className="admin-filters" action="/admin/applications">
        <label className="field">
          Search applicants or jobs
          <input
            name="q"
            defaultValue={q}
            placeholder="Name, email or job title"
          />
        </label>
        <label className="field">
          Status
          <select name="status" defaultValue={status || ""}>
            <option value="">All statuses</option>
            {applicationStatuses.map((s) => (
              <option key={s} value={s}>
                {statusLabels[s]}
              </option>
            ))}
          </select>
        </label>
        <button className="button">Search</button>
        <Link className="text-link" href="/admin/applications">
          Clear
        </Link>
      </form>
      {rows.length ? (
        <AdminApplicationsBoard
          rows={boardRows}
          careersFromEmail={careersEmailConfig?.from ?? null}
          aiDraftAvailable={aiDraftAvailable}
          unifiedRecruitmentEnabled={unifiedRecruitmentEnabled}
          initialWorkzoneDetection={savedWorkzone.itemsByKey}
          initialWorkzoneCheckedAt={savedWorkzone.latestCheckedAt}
          initialSelectedId={
            params.id && boardRows.some((r) => r.id === params.id)
              ? params.id
              : null
          }
        />
      ) : (
        <div className="empty-state">
          <h2>No applications found</h2>
          <p>Try another search or status filter.</p>
        </div>
      )}
      <nav aria-label="Application pages" className="pagination">
        {page > 1 && (
          <Link className="button secondary small" href={pageUrl(page - 1)}>
            Previous
          </Link>
        )}
        <span>Page {page}</span>
        {page * 25 < total[0].total && (
          <Link className="button secondary small" href={pageUrl(page + 1)}>
            Next
          </Link>
        )}
      </nav>
    </>
  );
}
