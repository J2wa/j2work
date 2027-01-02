import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { and, count, eq, inArray, lt } from "drizzle-orm";
import { requireAdmin } from "@/lib/admin";
import {
  findExpiringActiveJobs,
  getOverdueReviewCutoff,
  summarizeSpecialistBench,
} from "@/lib/admin-helpers";
import { getSpecialistBenchSummary } from "@/lib/admin-specialists";
import {
  CALIBRATION_DOMAINS,
  CALIBRATION_EXAMS,
} from "@/lib/calibration-catalog";
import { db } from "@/lib/db";
import {
  applicationEmails,
  applications,
  domainSpecialists,
  jobs,
} from "@/lib/db/schema";
import { emailConfiguration } from "@/lib/email";

const OVERDUE_REVIEW_DAYS = 5;

export default async function Page() {
  await requireAdmin();
  const overdueCutoff = getOverdueReviewCutoff(OVERDUE_REVIEW_DAYS);
  const [
    groups,
    activeJobRows,
    poolSpecialists,
    benchSummary,
    failedEmailRows,
    overdueRows,
  ] = await Promise.all([
    db()
      .select({ status: applications.status, total: count() })
      .from(applications)
      .groupBy(applications.status),
    db()
      .select({
        id: jobs.id,
        title: jobs.title,
        intakeForm: jobs.intakeForm,
      })
      .from(jobs)
      .where(eq(jobs.isActive, true)),
    db().select({ total: count() }).from(domainSpecialists),
    getSpecialistBenchSummary(),
    db()
      .select({ total: count() })
      .from(applicationEmails)
      .where(inArray(applicationEmails.state, ["failed", "needs_review"])),
    db()
      .select({ total: count() })
      .from(applications)
      .where(
        and(
          eq(applications.status, "submitted"),
          lt(applications.submittedAt, overdueCutoff),
        ),
      ),
  ]);

  const totals = Object.fromEntries(groups.map((g) => [g.status, g.total]));
  const totalApplications = groups.reduce((n, g) => n + g.total, 0);
  const awaitingReview = totals.submitted || 0;
  const failedNotifications = failedEmailRows[0]?.total ?? 0;
  const overdueReviews = overdueRows[0]?.total ?? 0;
  const expiring = findExpiringActiveJobs(activeJobRows);

  const benchDisplay = summarizeSpecialistBench(
    benchSummary.podReadyByDomain,
    CALIBRATION_DOMAINS.map((key) => ({
      key,
      shortTitle: CALIBRATION_EXAMS[key].shortTitle,
    })),
  );

  const attentionItems: Array<{
    key: string;
    label: string;
    detail: string;
    href: string;
    cta: string;
    tone: "danger" | "warning";
  }> = [];

  if (failedNotifications > 0) {
    attentionItems.push({
      key: "failed-notifications",
      label: `${failedNotifications} notification ${failedNotifications === 1 ? "failure" : "failures"}`,
      detail: "Failed or needs-review internal notification emails.",
      href: "/admin/applications",
      cta: "Inspect & retry",
      tone: "danger",
    });
  }
  if (overdueReviews > 0) {
    attentionItems.push({
      key: "overdue-reviews",
      label: `${overdueReviews} overdue ${overdueReviews === 1 ? "review" : "reviews"}`,
      detail: `Submitted more than ${OVERDUE_REVIEW_DAYS} days ago without a status update.`,
      href: "/admin/applications?status=submitted",
      cta: "Open queue",
      tone: "warning",
    });
  }
  if (expiring.expired.length > 0) {
    attentionItems.push({
      key: "expired-jobs",
      label: `${expiring.expired.length} active ${expiring.expired.length === 1 ? "role past" : "roles past"} deadline`,
      detail: expiring.expired.map((j) => `${j.title} (${j.deadline})`).join(" · "),
      href: "/admin/jobs",
      cta: "Update deadlines",
      tone: "danger",
    });
  }
  if (expiring.expiringSoon.length > 0) {
    attentionItems.push({
      key: "expiring-jobs",
      label: `${expiring.expiringSoon.length} ${expiring.expiringSoon.length === 1 ? "role closing" : "roles closing"} within 7 days`,
      detail: expiring.expiringSoon
        .map(
          (j) =>
            `${j.title} (${j.daysRemaining === 0 ? "today" : `in ${j.daysRemaining}d`})`,
        )
        .join(" · "),
      href: "/admin/jobs",
      cta: "Review roles",
      tone: "warning",
    });
  }

  const stats = [
    {
      label: "Awaiting review",
      value: awaitingReview,
      href: "/admin/applications?status=submitted",
      priority: awaitingReview > 0,
      cta: awaitingReview > 0 ? "Open queue" : "View queue",
    },
    {
      label: "Total applications",
      value: totalApplications,
      href: "/admin/applications",
      priority: false,
      cta: "View all",
    },
    {
      label: "Active openings",
      value: activeJobRows.length,
      href: "/admin/jobs",
      priority: false,
      cta: "Manage jobs",
    },
    {
      label: "Calibrated specialists",
      value: benchSummary.totalCalibrated,
      href: "/admin/talent-bench?status=calibrated",
      priority: false,
      cta: "Open bench",
    },
    {
      label: "Pod-Ready bench",
      value: benchSummary.podReadyTotal,
      href: "/admin/talent-bench?status=pod_ready",
      priority: false,
      cta: "Filter ready",
    },
  ];
  const configured = emailConfiguration();

  return (
    <>
      <div className="portal-welcome">
        <div>
          <div className="eyebrow">Recruitment</div>
          <h1>Dashboard</h1>
          <p>
            {awaitingReview > 0
              ? `${awaitingReview} ${awaitingReview === 1 ? "application needs" : "applications need"} review.`
              : "All submitted applications have been reviewed."}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {awaitingReview > 0 ? (
            <>
              <Link
                href="/admin/applications?status=submitted"
                className="button"
              >
                Review applications ({awaitingReview})
              </Link>
              <Link href="/admin/jobs" className="button secondary">
                Manage jobs
              </Link>
              <Link href="/admin/jobs?create=1" className="button secondary">
                Create role
              </Link>
            </>
          ) : (
            <>
              <Link href="/admin/jobs?create=1" className="button">
                Create role
              </Link>
              <Link href="/admin/jobs" className="button secondary">
                Manage jobs
              </Link>
              <Link href="/admin/applications" className="button secondary">
                Review applications
              </Link>
            </>
          )}
        </div>
      </div>

      {attentionItems.length > 0 && (
        <section
          className="panel admin-attention-panel mb-6"
          aria-label="Items needing attention"
        >
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle size={18} aria-hidden="true" />
            <h2>Needs attention</h2>
          </div>
          <ul className="admin-attention-list">
            {attentionItems.map((item) => (
              <li key={item.key} data-tone={item.tone}>
                <div>
                  <strong>{item.label}</strong>
                  <p>{item.detail}</p>
                </div>
                <Link className="button small secondary" href={item.href}>
                  {item.cta}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="admin-stats">
        {stats.map(({ label, value, href, priority, cta }) => (
          <Link
            className={`panel admin-stat-link${priority ? " is-priority" : ""}`}
            key={label}
            href={href}
          >
            <span>{label}</span>
            <strong>{value}</strong>
            <small className="admin-stat-cta">
              {cta} <ArrowRight size={13} aria-hidden="true" />
            </small>
          </Link>
        ))}
      </div>

      <div className="panel mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>Specialist bench &amp; tiering</h2>
            <p className="mt-1 text-muted">
              {benchSummary.verifiedSpecialists} verified specialists ·{" "}
              {benchSummary.seniorAdjudicators} senior adjudicators ·{" "}
              {benchSummary.podReadyManilaOvernight} pod-ready on Manila
              Overnight · {poolSpecialists[0].total} public talent-pool entries
            </p>
          </div>
          <span className="status-badge shortlisted">
            {benchSummary.podReadyTotal} Pod-Ready
          </span>
        </div>
        {benchDisplay.activeDomains.length > 0 && (
          <div className="bench-domain-pills mt-4">
            {benchDisplay.activeDomains.map((domain) => (
              <Link
                key={domain.key}
                href={`/admin/talent-bench?domain=${domain.key}&status=pod_ready`}
                className="bench-domain-pill"
              >
                <span>{domain.shortTitle}</span>
                <strong>{domain.count} pod-ready</strong>
              </Link>
            ))}
          </div>
        )}
        {benchDisplay.emptySummary && (
          <p className="mt-3 text-sm text-muted">{benchDisplay.emptySummary}</p>
        )}
        <Link className="text-link mt-4" href="/admin/talent-bench">
          Open unified talent bench{" "}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <div className="panel admin-settings-strip">
        <div className="flex flex-wrap items-center gap-3">
          <h2>Application notifications</h2>
          <span
            className={`status-badge ${configured ? "shortlisted" : "reviewing"}`}
          >
            {configured ? "Configured" : "Setup needed"}
          </span>
          <span className="text-sm text-muted">
            {configured
              ? "Resend email delivery is active."
              : "Configure email variables in Vercel to send notifications."}
          </span>
        </div>
        <Link className="text-link" href="/admin/settings">
          Notification settings <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </>
  );
}
