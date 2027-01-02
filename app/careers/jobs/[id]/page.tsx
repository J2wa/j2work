import { verificationBlock } from "@/lib/verification/application";
import { requiredVariety, verificationPath } from "@/lib/verification/projects";
import { withReturnPath } from "@/lib/return-path";
import { requirement } from "@/lib/linguists/store";
import { applicationMinutes, locations } from "@/lib/role-discovery";
import { expired } from "@/lib/intake";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, ne } from "drizzle-orm";
import {
  AlertCircle,
  ArrowUpRight,
  Briefcase,
  Calendar,
  ChevronRight,
  Clock,
  Languages,
  MapPin,
  Zap,
} from "lucide-react";
import { BackToRolesLink } from "@/components/back-to-roles-link";
import { JobHeaderImage } from "@/components/job-header-image";
import { RoleHourlyRates } from "@/components/hourly-rates";
import { ShareRoleButton } from "@/components/share-role-button";
import { ApplicationReceipt } from "@/components/application-receipt";
import { ApplyButton } from "@/components/apply-button";
import { ApplyForm } from "@/components/apply-form";
import { PreparationChecklist } from "@/components/preparation-checklist";
import { MobileStickyAction } from "@/components/mobile-sticky-action";
import { RoleViewTracker } from "@/components/role-view-tracker";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { applications, calibrationAttempts, jobs } from "@/lib/db/schema";
import { formatRoleLabel } from "@/lib/role-display";
import {
  buildPreparationChecklist,
  classifyOpportunity,
  extractLanguages,
  extractMaterialConditions,
  extractWorkType,
  formatCleanLocation,
  formatLanguagesSummary,
  parseStructuredDescription,
} from "@/lib/role-metadata";

function mapEmploymentType(workSetting: string): string {
  if (workSetting === "Full-Time") return "FULL_TIME";
  if (workSetting === "Part-Time") return "PART_TIME";
  return "CONTRACTOR";
}

function isPhilippineLocation(loc: string | null | undefined): boolean {
  if (!loc || !loc.trim()) return true;
  return /(philippines|manila|quezon|cebu|davao|makati|taguig|pasig|\bqc\b|\bph\b)/i.test(
    loc,
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const job = await db().query.jobs.findFirst({
    where: and(eq(jobs.id, id), eq(jobs.isActive, true)),
  });
  if (!job || (job.intakeForm && expired(job.intakeForm)))
    return { robots: { index: false }, title: "Role not found — ACES Careers" };
  const desc = (job.summary || job.description).slice(0, 158);
  return {
    title: job.title,
    description: desc,
    alternates: {
      canonical: `https://careers.acesintelligence.xyz/careers/jobs/${job.id}`,
    },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  const applicant = session?.user;
  const [job, application, passedRows, cardResult] = await Promise.all([
    db().query.jobs.findFirst({
      where: and(eq(jobs.id, id), eq(jobs.isActive, true)),
    }),
    applicant
      ? db().query.applications.findFirst({
          where: and(
            eq(applications.jobId, id),
            eq(applications.applicantId, applicant.id),
          ),
        })
      : Promise.resolve(undefined),
    applicant
      ? db()
          .selectDistinct({ domain: calibrationAttempts.domain })
          .from(calibrationAttempts)
          .where(
            and(
              eq(calibrationAttempts.applicantId, applicant.id),
              eq(calibrationAttempts.status, "passed"),
            ),
          )
      : Promise.resolve([]),
    applicant
      ? db()
          .$client.execute({
            sql: "SELECT details, revision FROM talent_cards WHERE applicant = ?",
            args: [applicant.id],
          })
          .catch(() => ({ rows: [] }))
      : Promise.resolve({ rows: [] }),
  ]);
  if (!job) notFound();
  const closed = Boolean(job.intakeForm && expired(job.intakeForm));
  const verification =
    application || closed
      ? null
      : await verificationBlock(db(), job.id, applicant?.id);
  const gate =
    applicant && !application
      ? (
          await db().all<{ title: string; language: string }>(
            requirement(id, applicant.id),
          )
        )[0]
      : null;

  const related = await db().query.jobs.findMany({
    columns: {
      id: true,
      title: true,
      department: true,
      location: true,
      remote: true,
      roleType: true,
      intakeForm: true,
    },
    where: and(
      eq(jobs.isActive, true),
      eq(jobs.department, job.department),
      ne(jobs.id, id),
    ),
    orderBy: [desc(jobs.isUrgent), desc(jobs.createdAt)],
  });

  const relatedRoles = related
    .filter((j) => !j.intakeForm || !expired(j.intakeForm))
    .slice(0, 3);
  const opportunity = classifyOpportunity(job);
  const roleType = extractWorkType(job);
  const workSetting = formatRoleLabel(job.workSetting);
  const cleanLocation = formatCleanLocation(
    job.eligibleCountry?.trim() || job.location,
    job.remote,
  );
  const languages = extractLanguages(job);
  const languageSummary = formatLanguagesSummary(job, 6);
  const materialConditions = extractMaterialConditions(job);
  const descriptionSections = parseStructuredDescription(job.description);
  const postedLabel = job.createdAt.toLocaleDateString("en-PH", {
    dateStyle: "medium",
    timeZone: "Asia/Manila",
  });

  const passedDomains = passedRows.map((row) => row.domain);
  const assessmentTrack = job.intakeForm?.assessment || null;
  const assessmentPassed = Boolean(
    assessmentTrack && passedDomains.includes(assessmentTrack),
  );
  const cardRow = cardResult.rows[0];
  const cardRevision = String(cardRow?.revision ?? "");
  let hasCredentials = false;
  let hasSample = false;
  if (cardRow?.details) {
    try {
      const parsed = JSON.parse(String(cardRow.details)) as {
        values?: Record<string, string>;
      };
      hasCredentials = Boolean(parsed.values?.credentials?.trim());
      hasSample = Boolean(parsed.values?.sample?.trim());
    } catch {
      // Ignore malformed legacy JSON.
    }
  }

  const checklist = buildPreparationChecklist(job, {
    jobId: id,
    signedIn: Boolean(applicant),
    resumeReady: Boolean(applicant?.resumeUrl),
    resumeName: applicant?.resumeName ?? null,
    passedDomains,
    hasCredentials,
    hasSample,
  });

  const intakeVersion = job.intakeForm
    ? JSON.stringify(job.intakeForm)
    : undefined;
  const existingReceipt = application
    ? {
        id: application.id,
        submittedAt: application.submittedAt.toISOString(),
        resumeName: application.resumeName,
        status: application.status,
      }
    : null;

  const stickyLabel = existingReceipt
    ? "View application"
    : verification
      ? verification.action
      : opportunity.isSupplier
        ? "Send an inquiry"
        : !applicant
          ? "Sign in to apply"
          : assessmentTrack && !assessmentPassed
            ? "Take required assessment"
            : job.intakeForm
              ? "Start application"
              : applicant.resumeUrl
                ? "Review application"
                : "Add résumé";

  const salaryCurrency = job.hourlyRateUsdCents
    ? "USD"
    : job.hourlyRatePhpCents
      ? "PHP"
      : null;
  const minCents = job.hourlyRateUsdCents ?? job.hourlyRatePhpCents ?? null;
  const maxCents =
    job.hourlyRateUsdMaxCents ?? job.hourlyRatePhpMaxCents ?? null;

  const countries = new Set<string>();
  const listedLocations = locations(job);
  const regions = new Intl.DisplayNames(["en"], {
    type: "region",
    fallback: "none",
  });
  for (const code of [
    "PH",
    "US",
    "CA",
    "GB",
    "AU",
    "SG",
    "ZA",
    "MY",
    "FR",
    "ES",
    "DE",
    "IT",
    "CN",
    "TW",
    "JP",
    "KR",
    "IN",
    "ID",
    "TH",
    "VN",
    "BR",
    "MX",
    "NZ",
    "AE",
    "PT",
    "NL",
  ]) {
    const name = regions.of(code);
    if (name && listedLocations.includes(name)) countries.add(name);
  }
  const jobPostingJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    identifier: {
      "@type": "PropertyValue",
      name: "ACES Intelligence",
      value: job.id,
    },
    title: job.title,
    description: `${job.description}\n\nRequirements:\n${job.requirements}`,
    datePosted: job.createdAt.toISOString().slice(0, 10),
    ...(job.intakeForm?.deadline
      ? { validThrough: job.intakeForm.deadline + "T23:59:59+08:00" }
      : {}),
    employmentType: mapEmploymentType(job.workSetting),
    directApply: !requiredVariety(job.id) && !assessmentTrack && !gate,
    hiringOrganization: {
      "@type": "Organization",
      name: "ACES Intelligence",
      sameAs: "https://acesintelligence.xyz",
      logo: "https://careers.acesintelligence.xyz/aces-logo.png",
    },
    ...(job.remote
      ? {
          jobLocationType: "TELECOMMUTE",
          ...(countries.size
            ? {
                applicantLocationRequirements: Array.from(
                  countries,
                  (name) => ({ "@type": "Country", name }),
                ),
              }
            : {}),
        }
      : {
          jobLocation: {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressLocality: job.location || "Manila",
              ...(isPhilippineLocation(job.location)
                ? { addressCountry: "PH" }
                : {}),
            },
          },
        }),
    ...(salaryCurrency && minCents
      ? {
          baseSalary: {
            "@type": "MonetaryAmount",
            currency: salaryCurrency,
            value: {
              "@type": "QuantitativeValue",
              ...(maxCents && maxCents > minCents
                ? { minValue: minCents / 100, maxValue: maxCents / 100 }
                : { value: minCents / 100 }),
              unitText: "HOUR",
            },
          },
        }
      : {}),
  };

  return (
    <>
      {!closed &&
        !opportunity.isSupplier &&
        opportunity.category !== "talent_pool" && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(jobPostingJsonLd).replace(/</g, "\\u003c"),
            }}
          />
        )}
      <RoleViewTracker
        jobId={job.id}
        flowType={job.intakeForm ? "project" : "standard"}
      />
      <div className="role-breadcrumb-row">
        <nav className="role-breadcrumb" aria-label="Breadcrumb">
          <BackToRolesLink />
          <ChevronRight
            size={14}
            className="role-breadcrumb-sep"
            aria-hidden="true"
          />
          <span className="role-breadcrumb-dept">
            {formatRoleLabel(job.department)}
          </span>
          <ChevronRight
            size={14}
            className="role-breadcrumb-sep"
            aria-hidden="true"
          />
          <span className="role-breadcrumb-current" aria-current="page">
            {job.title}
          </span>
        </nav>
        <ShareRoleButton />
      </div>
      <div className="role-layout">
        <article className="role-article">
          <div className="role-row-kicker">
            <span
              className="opportunity-pill"
              data-category={opportunity.category}
            >
              {opportunity.label}
            </span>
            <p className="role-department">{formatRoleLabel(job.department)}</p>
            {job.isUrgent ? (
              <span className="urgent-badge">
                <Zap size={12} aria-hidden="true" /> Urgent hiring
              </span>
            ) : null}
          </div>
          <h1 className="role-title">{job.title}</h1>
          <div className="role-rate-strip">
            <RoleHourlyRates job={job} />
          </div>
          <div className="job-meta role-meta">
            <span className="role-meta-pill">
              <MapPin size={14} aria-hidden="true" />
              {cleanLocation}
            </span>
            {languageSummary && (
              <span
                className="role-meta-pill"
                title={languages.length > 6 ? languages.join(", ") : undefined}
              >
                <Languages size={14} aria-hidden="true" />
                {languageSummary}
              </span>
            )}
            <span className="role-meta-pill">
              <Briefcase size={14} aria-hidden="true" />
              {roleType}
            </span>
            {workSetting !== roleType && (
              <span className="role-meta-pill">
                <Clock size={14} aria-hidden="true" />
                {workSetting}
              </span>
            )}
            <span className="role-meta-pill">
              <Calendar size={14} aria-hidden="true" />
              Posted {postedLabel}
            </span>
          </div>

          {materialConditions.length > 0 && (
            <section
              className="material-conditions"
              aria-labelledby="key-conditions-heading"
            >
              <h2 id="key-conditions-heading">
                <AlertCircle size={17} aria-hidden="true" /> Key conditions
                before you apply
              </h2>
              <ul>
                {materialConditions.map((condition) => (
                  <li key={`${condition.kind}-${condition.label}`}>
                    <strong>{condition.label}:</strong> {condition.detail}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted mt-2">
                Review our{" "}
                <Link href="/privacy" className="underline">
                  applicant privacy notice
                </Link>{" "}
                and{" "}
                <a
                  href="https://acesintelligence.xyz/legal"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  full terms
                </a>{" "}
                before submitting.
              </p>
            </section>
          )}

          <JobHeaderImage url={job.headerImageUrl} />

          <div className="role-copy">
            {descriptionSections.map((section, idx) => (
              <div key={`${section.heading ?? "intro"}-${idx}`}>
                <h2>
                  {section.heading ??
                    (idx === 0 ? "About the role" : "Details")}
                </h2>
                {section.paragraphs.map((p, pIdx) => (
                  <p key={pIdx} className="whitespace-pre-line mb-3">
                    {p}
                  </p>
                ))}
                {section.bullets.length > 0 ? (
                  <ul className="mb-3">
                    {section.bullets.map((b, bIdx) => (
                      <li key={bIdx}>{b}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
            <h2>Requirements</h2>
            <ul>
              {job.requirements
                .split("\n")
                .filter(Boolean)
                .map((r, i) => (
                  <li key={i}>{r.replace(/^[-•]\s*/, "")}</li>
                ))}
            </ul>
          </div>
          <div className="workplace-next-step mt-6">
            <strong>Next steps after you apply</strong>
            <ol className="list-decimal pl-5 mt-2 space-y-1 text-sm">
              <li>Recruitment reviews your profile and submitted materials.</li>
              <li>
                {requiredVariety(job.id)
                  ? "Shortlisted candidates may be invited to interviews or a trial recording."
                  : "Shortlisted candidates may be asked to complete an assessment or credential verification."}
              </li>
              <li>
                Selected hires receive an ACES Workzone invitation email to sign
                agreements and begin work.
              </li>
            </ol>
          </div>
        </article>

        <div className="role-sticky-rail">
          <section className="role-spec-card" aria-label="Role snapshot">
            <div className="role-spec-head">
              <RoleHourlyRates job={job} />
              {job.isUrgent ? (
                <span className="urgent-badge">
                  <Zap size={12} aria-hidden="true" /> Urgent
                </span>
              ) : null}
            </div>
            <dl className="role-spec-grid">
              <div>
                <dt>Location</dt>
                <dd>{cleanLocation}</dd>
              </div>
              <div>
                <dt>Format</dt>
                <dd>{roleType}</dd>
              </div>
              {languageSummary ? (
                <div>
                  <dt>Languages</dt>
                  <dd>{languageSummary}</dd>
                </div>
              ) : null}
              <div>
                <dt>Deadline</dt>
                <dd>{job.intakeForm?.deadline || "Open until filled"}</dd>
              </div>
            </dl>
            {!closed && !existingReceipt && (
              <p className="text-sm text-muted">
                Allow about {applicationMinutes(job)} minutes for the form,
                excluding document preparation and assessments.
                {verification &&
                  " Allow another 10–15 minutes for your CV and voice samples."}
              </p>
            )}
            <div className="role-spec-gate">
              <span className="text-muted font-medium">Readiness</span>
              {existingReceipt ? (
                <span className="status-badge shortlisted">Applied</span>
              ) : closed ? (
                <span>Closed</span>
              ) : verification ? (
                <span className="status-badge attempt-needs_review">
                  Voice verification required
                </span>
              ) : gate ? (
                <span className="status-badge attempt-needs_review">
                  Language test required
                </span>
              ) : assessmentTrack && assessmentPassed ? (
                <span className="status-badge shortlisted">
                  Assessment passed
                </span>
              ) : assessmentTrack && !assessmentPassed ? (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="status-badge attempt-needs_review">
                    Calibration required
                  </span>
                  <Link
                    href={`/calibration?domain=${encodeURIComponent(assessmentTrack)}`}
                    className="text-link text-xs"
                  >
                    Unlock
                  </Link>
                </span>
              ) : (
                <span className="status-badge shortlisted">Direct apply</span>
              )}
            </div>
          </section>

          {existingReceipt ? (
            <aside id="apply-panel" className="apply-panel">
              <ApplicationReceipt
                title={job.title}
                isSupplier={opportunity.isSupplier}
                alreadySubmitted
                receipt={existingReceipt}
              />
            </aside>
          ) : closed ? (
            <aside id="apply-panel" className="apply-panel">
              <h2>Applications closed</h2>
              <Link className="text-link" href="/careers">
                Explore other roles →
              </Link>
            </aside>
          ) : verification ? (
            <aside id="apply-panel" className="apply-panel scroll-mt-24">
              <h2>Verification required</h2>
              <p>{verification.message}</p>
              <p className="text-sm text-muted">
                Include your education history, spoken introduction and four
                readings. Identity and residence documents are optional. Some
                trial tasks may take place on site.{" "}
                <Link className="text-link" href="/privacy">
                  How your files are used
                </Link>
              </p>
              <a
                className="button"
                data-final-submit="true"
                href={
                  applicant
                    ? verificationPath(job.id)
                    : withReturnPath("/login", verificationPath(job.id))
                }
              >
                {verification.action}
              </a>
            </aside>
          ) : gate ? (
            <aside id="apply-panel" className="apply-panel">
              <h2>Language assessment required</h2>
              <p>
                {gate.title} · {gate.language}
              </p>
              <a className="button" href="/careers/languages?tab=assess">
                Open assessments
              </a>
            </aside>
          ) : job.intakeForm ? (
            <aside
              id="apply-panel"
              className={
                requiredVariety(job.id)
                  ? "apply-panel ac-intake scroll-mt-24"
                  : "apply-panel ac-intake"
              }
            >
              <h2>
                {opportunity.isSupplier
                  ? "Before you inquire"
                  : "Before you apply"}
              </h2>
              {requiredVariety(job.id) && (
                <p>Verification approved for {requiredVariety(job.id)}.</p>
              )}
              <PreparationChecklist items={checklist} />
              {expired(job.intakeForm) ? (
                <p>Applications closed</p>
              ) : (
                <div className="apply-action" data-final-submit="true">
                  <ApplyButton
                    adaptive
                    isSupplier={opportunity.isSupplier}
                    jobId={id}
                    title={job.title}
                    signedIn={Boolean(applicant)}
                    applied={false}
                    resumeRequired={job.intakeForm.resume === "required"}
                    resumeReady={Boolean(applicant?.resumeUrl)}
                    resumeName={applicant?.resumeName || "Your saved résumé"}
                    userId={applicant?.id ?? null}
                    intakeVersion={intakeVersion}
                    cardRevision={cardRevision}
                    assessmentTrack={assessmentTrack}
                    assessmentPassed={assessmentPassed}
                    surface="detail"
                  />
                </div>
              )}
            </aside>
          ) : applicant?.resumeUrl ? (
            <ApplyForm
              jobId={id}
              title={job.title}
              isSupplier={opportunity.isSupplier}
              applied={false}
              resumeName={applicant.resumeName || "Your saved résumé"}
              materialConditions={materialConditions}
            />
          ) : (
            <aside id="apply-panel" className="apply-panel apply-panel-guest">
              <h2>
                {opportunity.isSupplier
                  ? "Send an inquiry"
                  : "Apply for this role"}
              </h2>
              <p>
                {applicant
                  ? "Add your résumé to review and submit your application."
                  : opportunity.isSupplier
                    ? "Sign in or create an account to send a partner inquiry."
                    : "Sign in or create a profile to apply."}
              </p>
              <PreparationChecklist items={checklist} />
              <div className="apply-action" data-final-submit="true">
                <ApplyButton
                  isSupplier={opportunity.isSupplier}
                  jobId={id}
                  title={job.title}
                  applied={false}
                  signedIn={Boolean(applicant)}
                  resumeRequired
                  resumeReady={false}
                  userId={applicant?.id ?? null}
                  surface="detail"
                />
              </div>
            </aside>
          )}
        </div>
      </div>

      {!existingReceipt && !closed && (
        <MobileStickyAction label={stickyLabel} targetId="apply-panel" />
      )}

      {relatedRoles.length > 0 && (
        <section
          className="mt-10 pt-8 border-t border-[var(--line)]"
          aria-labelledby="related-roles-heading"
        >
          <h2 id="related-roles-heading" className="text-xl font-bold mb-4">
            More roles in {formatRoleLabel(job.department)}
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {relatedRoles.map((r) => (
              <Link
                key={r.id}
                href={`/careers/jobs/${r.id}`}
                className="panel flex flex-col gap-2 hover:border-[var(--primary)] transition-colors"
              >
                <span className="role-department">
                  {formatRoleLabel(r.roleType)}
                </span>
                <strong className="text-base">{r.title}</strong>
                <span className="text-sm text-muted">
                  {formatCleanLocation(r.location, r.remote)}
                </span>
                <span className="text-link mt-auto text-sm">
                  View role <ArrowUpRight size={14} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
