import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { and, desc, eq } from "drizzle-orm";
import { Footer, PublicHeader } from "@/components/brand";
import { SessionRefresh } from "@/components/session-refresh";
import { TalentPoolEntry } from "@/components/talent-pool-entry";
import { VerificationBadge } from "@/components/verification-badge";
import { isDomainProofRequired } from "@/lib/assessment-gates";
import { getSession } from "@/lib/auth";
import { resolveConsentState } from "@/lib/consent";
import { db } from "@/lib/db";
import { jobs, user } from "@/lib/db/schema";
import { expired } from "@/lib/intake";
import {
  formatCleanLocation,
  formatCompensationSummary,
  oneSentenceSummary,
} from "@/lib/role-metadata";
import { mapCalibrationDomainToBadgeId } from "@/lib/verification-badges";

export const metadata = {
  title: "Talent pool",
  description:
    "Join the ACES Talent Pool with a full applicant profile or submit a quick specialist registration for future AI projects.",
  alternates: { canonical: "/talent-pool" },
};
export const dynamic = "force-dynamic";

export default async function TalentPoolPage() {
  const hasDb = Boolean(process.env.TURSO_DATABASE_URL);
  const [session, rawPoolJobs] = await Promise.all([
    hasDb ? getSession() : Promise.resolve(null),
    hasDb
      ? db().query.jobs.findMany({
          columns: {
            id: true,
            title: true,
            department: true,
            roleType: true,
            location: true,
            remote: true,
            eligibleCountry: true,
            summary: true,
            opportunityType: true,
            payUnit: true,
            paySummaryNote: true,
            hourlyRatePhpCents: true,
            hourlyRatePhpMaxCents: true,
            hourlyRateUsdCents: true,
            hourlyRateUsdMaxCents: true,
            intakeForm: true,
            isUrgent: true,
            createdAt: true,
          },
          where: and(
            eq(jobs.isActive, true),
            eq(jobs.opportunityType, "future_project_pool"),
          ),
          orderBy: [desc(jobs.isUrgent), desc(jobs.createdAt)],
        })
      : Promise.resolve([]),
  ]);
  const poolJobs = rawPoolJobs.filter(
    (job) => !job.intakeForm || !expired(job.intakeForm),
  );
  const fresh = session
    ? await db().query.user.findFirst({ where: eq(user.id, session.user.id) })
    : null;
  const consent = fresh ? resolveConsentState(fresh) : null;

  return (
    <>
      {session && <SessionRefresh />}
      <PublicHeader accountRole={session?.user.role} />
      <main id="main" className="shell portal-main max-w-[1040px]">
        <div className="portal-welcome">
          <div>
            <span className="eyebrow">Talent pool</span>
            <h1>Join the ACES Talent Pool</h1>
            <p className="max-w-[64ch]">
              Share your skills, languages, or domain expertise so recruitment
              can invite you to upcoming AI evaluation, voice, data, and
              specialist projects.
            </p>
          </div>
          <Link href="/careers" className="button secondary">
            Browse open roles
          </Link>
        </div>

        {poolJobs.length > 0 && (
          <section
            className="expert-pool-section"
            aria-labelledby="expert-pools-heading"
          >
            <div className="expert-pool-head">
              <div>
                <h2 id="expert-pools-heading">Expert project talent pools</h2>
                <p>
                  Apply directly to domain-verified and skill-calibrated project
                  rosters for upcoming AI engagements.
                </p>
              </div>
              <Link
                href="/careers?audience=talent_pools"
                className="text-link"
              >
                View on Careers <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <div className="expert-pool-grid">
              {poolJobs.map((job) => {
                const assessment = job.intakeForm?.assessment || null;
                const needsProof = assessment
                  ? isDomainProofRequired(assessment)
                  : false;
                const location = formatCleanLocation(
                  job.eligibleCountry?.trim() || job.location,
                  job.remote,
                );
                const compensation = formatCompensationSummary(job);
                return (
                  <article key={job.id} className="expert-pool-card">
                    <div className="expert-pool-top">
                      {assessment ? (
                        <VerificationBadge
                          variant="token"
                          kind="domain"
                          id={mapCalibrationDomainToBadgeId(assessment)}
                          tier="verified_specialist"
                          size={36}
                        />
                      ) : null}
                      {assessment ? (
                        <span
                          className="expert-pool-gate"
                          data-gate={needsProof ? "proof" : "skill"}
                        >
                          {needsProof
                            ? "Domain proof · 24–48h"
                            : "Instant skill track"}
                        </span>
                      ) : (
                        <span className="expert-pool-gate">
                          Future project pool
                        </span>
                      )}
                    </div>
                    <h3>
                      <Link href={`/careers/jobs/${job.id}`}>{job.title}</Link>
                    </h3>
                    <p className="expert-pool-meta">
                      <MapPin size={14} aria-hidden="true" />
                      {location}
                    </p>
                    <p className="expert-pool-summary">
                      {oneSentenceSummary(job.summary)}
                    </p>
                    <div className="expert-pool-foot">
                      <span>{compensation.primary || "Project rates"}</span>
                      <Link
                        href={`/careers/jobs/${job.id}`}
                        className="text-link"
                      >
                        View pool &amp; apply{" "}
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {session && consent ? (
          <div className="panel grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2>Your talent-pool matching setting</h2>
                <p className="mt-1 text-muted">
                  Saving your expertise alone leaves this matching setting
                  unchanged.
                </p>
              </div>
              <span
                className="status-badge"
                data-status={
                  consent.state === "opted_in"
                    ? "shortlisted"
                    : consent.state === "withdrawn"
                      ? "not_selected"
                      : "submitted"
                }
              >
                {consent.state === "opted_in"
                  ? "Matching on"
                  : consent.state === "withdrawn"
                    ? "Withdrawn"
                    : "Matching off"}
              </span>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/careers/profile#talent-pool-consent"
                className="button"
              >
                Manage matching preference
              </Link>
              <Link href="/careers/expertise" className="button secondary">
                Update expertise &amp; skills{" "}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="panel">
            <TalentPoolEntry />
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
