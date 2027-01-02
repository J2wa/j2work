import { discoveryStats } from "@/lib/discovery-metrics";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { getFunnelSummary } from "@/lib/analytics";
import { applicantEmailConfiguration, emailConfiguration } from "@/lib/email";

export const metadata = {
  title: "Recruitment settings",
};

const EVENT_LABELS: Record<string, string> = {
  role_view: "Role views",
  application_start: "Application starts",
  application_step_exit: "Step exits",
  application_submit: "Submissions",
  upload_failure: "Upload failures",
  first_recruiter_review: "First recruiter reviews",
};

export default async function Page() {
  await requireAdmin();
  const configured = emailConfiguration();
  const applicantMail = applicantEmailConfiguration();
  const aiDraftAvailable = Boolean(process.env.GEMINI_API_KEY?.trim());
  const [funnel, stats] = await Promise.all([
    getFunnelSummary(30),
    discoveryStats().catch(() => null),
  ]);
  const total = (eventName: string) =>
    funnel.rows
      .filter((r) => r.eventName === eventName)
      .reduce((sum, r) => sum + r.total, 0);
  const ratio = (a: string, b: string) =>
    total(b) ? ((100 * total(a)) / total(b)).toFixed(1) + "%" : "—";

  return (
    <>
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Administration</span>
          <h1>Recruitment settings</h1>
          <p>
            Email notification status, applicant messaging configuration,
            drafting integrations, and privacy-safe funnel metrics.
          </p>
        </div>
        <Link href="/admin" className="button small secondary">
          <ArrowLeft size={15} aria-hidden="true" /> Back to overview
        </Link>
      </div>

      <div className="grid gap-5">
        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>Application notifications &amp; Resend</h2>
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
          <div className="mt-4 flex flex-wrap gap-4">
            <Link className="text-link" href="/admin/applications">
              Open applications queue{" "}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>Applicant email sender</h2>
            <span
              className={`status-badge ${applicantMail?.from ? "shortlisted" : "reviewing"}`}
            >
              {applicantMail?.from ? "Ready" : "Not configured"}
            </span>
          </div>
          <p className="mt-3 text-muted">
            {applicantMail?.from
              ? `Outgoing applicant emails send from ${applicantMail.from}.`
              : "Set RESEND_API_KEY and RESEND_FROM_EMAIL to enable direct recruiter-to-applicant emails from the review panel."}
          </p>
        </section>

        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>Gemini email drafting</h2>
            <span
              className={`status-badge ${aiDraftAvailable ? "shortlisted" : "not_selected"}`}
            >
              {aiDraftAvailable ? "Enabled" : "Optional · Disabled"}
            </span>
          </div>
          <p className="mt-3 text-muted">
            {aiDraftAvailable
              ? "Recruiters can generate editable draft emails inside the applicant email composer."
              : "Set GEMINI_API_KEY on the server to enable optional AI-assisted email drafting inside the applicant composer."}
          </p>
        </section>

        <section className="panel" aria-labelledby="funnel-baseline-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="funnel-baseline-heading">
              Funnel baseline (last {funnel.days} days)
            </h2>
            <span className="status-badge">
              {funnel.totalEvents} events · No PII stored
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">
            Aggregated counts split by device class and application flow. Free
            text, names, emails, and documents are excluded.
            {funnel.avgFirstReviewHours != null
              ? ` Average time to first recruiter review: ${funnel.avgFirstReviewHours} hrs.`
              : ""}
          </p>
          <p className="mt-3">
            Starts per role view {ratio("application_start", "role_view")} ·
            Submissions per start{" "}
            {ratio("application_submit", "application_start")}
          </p>
          <p className="text-sm text-muted">
            Event ratios include repeat visits and applications started from the
            board.
          </p>
          {stats && (
            <div className="mt-4">
              <h3>Job discovery</h3>
              {stats.devices.map((d) => (
                <p key={d.device} className="text-sm mt-2">
                  <strong>
                    {d.device === "mobile" ? "Mobile" : "Desktop"}
                  </strong>{" "}
                  · {d.searches} submitted searches · {d.empty} with no matches
                  · {d.shortcuts} skill shortcuts · Average time to first role{" "}
                  {d.seconds === null ? "—" : d.seconds + " s"}
                </p>
              ))}
              <p className="text-sm mt-2">
                {stats.approved} of {stats.total} verification cases started in
                this period are currently approved.
              </p>
            </div>
          )}
          {funnel.rows.length > 0 ? (
            <div className="admin-table mt-4">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Event</th>
                    <th scope="col">Device</th>
                    <th scope="col">Flow</th>
                    <th scope="col">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {funnel.rows.map((row) => (
                    <tr
                      key={`${row.eventName}-${row.deviceClass}-${row.flowType}`}
                    >
                      <td data-label="Event">
                        {EVENT_LABELS[row.eventName] || row.eventName}
                      </td>
                      <td data-label="Device">{row.deviceClass}</td>
                      <td data-label="Flow">{row.flowType}</td>
                      <td data-label="Count">
                        <strong>{row.total}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">
              No funnel events recorded yet. Events populate automatically as
              visitors browse roles, start applications, and recruiters review
              submissions.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
