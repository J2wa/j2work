import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { count, eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/admin";
import { getSpecialistBenchSummary } from "@/lib/admin-specialists";
import {
  CALIBRATION_DOMAINS,
  CALIBRATION_EXAMS,
} from "@/lib/calibration-catalog";
import { db } from "@/lib/db";
import { applications, domainSpecialists, jobs } from "@/lib/db/schema";
import { emailConfiguration } from "@/lib/email";

export default async function Page() {
  await requireAdmin();
  const [groups, active, poolSpecialists, benchSummary] = await Promise.all([
    db()
      .select({ status: applications.status, total: count() })
      .from(applications)
      .groupBy(applications.status),
    db().select({ total: count() }).from(jobs).where(eq(jobs.isActive, true)),
    db().select({ total: count() }).from(domainSpecialists),
    getSpecialistBenchSummary(),
  ]);
  const totals = Object.fromEntries(groups.map((g) => [g.status, g.total]));
  const stats = [
    ["Total applications", groups.reduce((n, g) => n + g.total, 0)],
    ["Awaiting review", totals.submitted || 0],
    ["Active openings", active[0].total],
    ["Calibrated specialists", benchSummary.totalCalibrated],
    ["Pod-Ready bench", benchSummary.podReadyTotal],
  ];
  const configured = emailConfiguration();

  return (
    <>
      <div className="portal-welcome">
        <div>
          <div className="eyebrow">Recruitment</div>
          <h1>Dashboard</h1>
          <p>
            Manage applications, open roles, and the calibrated specialist
            bench.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/specialists" className="button secondary">
            Specialist bench
          </Link>
          <Link href="/admin/jobs" className="button">
            Manage jobs
          </Link>
        </div>
      </div>
      <div className="admin-stats">
        {stats.map(([label, value]) => (
          <div className="panel" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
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
        <div className="bench-domain-pills mt-4">
          {CALIBRATION_DOMAINS.map((key) => (
            <Link
              key={key}
              href={`/admin/specialists?domain=${key}&pod_ready=true`}
              className="bench-domain-pill"
            >
              <span>{CALIBRATION_EXAMS[key].shortTitle}</span>
              <strong>{benchSummary.podReadyByDomain[key]} pod-ready</strong>
            </Link>
          ))}
        </div>
        <Link className="text-link mt-4" href="/admin/specialists">
          Open specialist bench &amp; tiering{" "}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <div className="panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2>Application notifications</h2>
          <span
            className={`status-badge ${configured ? "shortlisted" : "reviewing"}`}
          >
            {configured ? "Configured" : "Setup needed"}
          </span>
        </div>
        <p className="mt-3 text-muted">
          {configured
            ? "Recruitment email is configured. Check notification delivery and retry failures from Applications. Verify your sending domain in Resend before going live."
            : "Email setup is incomplete. Configure RESEND_API_KEY, RESEND_FROM_EMAIL and CAREERS_SITE_URL in Vercel. Applications are saved and notifications remain queued until email is configured."}
        </p>
        <p className="mt-3 text-muted">
          Recruiters can draft and send applicant emails directly from
          Applications, with sent history visible inside each applicant&apos;s
          portal. Password recovery emails also use this Resend configuration.
        </p>
        <Link className="text-link mt-5" href="/admin/applications">
          Review applications <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </>
  );
}
