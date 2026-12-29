import {requirements,expired} from "@/lib/intake";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, ne } from "drizzle-orm";
import {
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  Calendar,
  Clock,
  MapPin,
  Zap,
} from "lucide-react";
import { JobHeaderImage } from "@/components/job-header-image";
import { RoleHourlyRates } from "@/components/hourly-rates";
import { ShareRoleButton } from "@/components/share-role-button";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { applications, jobs } from "@/lib/db/schema";
import { formatLocation, formatRoleLabel } from "@/lib/role-display";
import { ApplyButton } from "@/components/apply-button";
import { ApplyForm } from "@/components/apply-form";

function mapEmploymentType(workSetting: string): string {
  if (workSetting === "Full-Time") return "FULL_TIME";
  if (workSetting === "Part-Time") return "PART_TIME";
  return "CONTRACTOR";
}

function isNonCountryLocation(loc: string | null | undefined): boolean {
  if (!loc || !loc.trim()) return true;
  return /^(global|worldwide|remote|anywhere)$/i.test(loc.trim());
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
  if (!job) return { title: "Role not found — ACES Careers" };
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
  const [job, application] = await Promise.all([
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
  ]);
  if (!job) notFound();

  const relatedRoles = await db().query.jobs.findMany({
    columns: {
      id: true,
      title: true,
      department: true,
      location: true,
      remote: true,
      roleType: true,
    },
    where: and(
      eq(jobs.isActive, true),
      eq(jobs.department, job.department),
      ne(jobs.id, id),
    ),
    orderBy: [desc(jobs.isUrgent), desc(jobs.createdAt)],
    limit: 3,
  });

  const roleType = formatRoleLabel(job.roleType);
  const workSetting = formatRoleLabel(job.workSetting);
  const postedLabel = job.createdAt.toLocaleDateString("en-PH", {
    dateStyle: "medium",
    timeZone: "Asia/Manila",
  });

  const salaryCurrency = job.hourlyRateUsdCents
    ? "USD"
    : job.hourlyRatePhpCents
      ? "PHP"
      : null;
  const minCents = job.hourlyRateUsdCents ?? job.hourlyRatePhpCents ?? null;
  const maxCents = job.hourlyRateUsdMaxCents ?? job.hourlyRatePhpMaxCents ?? null;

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
    validThrough: job.intakeForm?.deadline||new Date(job.createdAt.getTime() + 90 * 86400 * 1000)
      .toISOString()
      .slice(0, 10),
    employmentType: mapEmploymentType(job.workSetting),
    directApply: true,
    hiringOrganization: {
      "@type": "Organization",
      name: "ACES Intelligence",
      sameAs: "https://acesintelligence.xyz",
      logo: "https://careers.acesintelligence.xyz/aces-logo.png",
    },
    ...(job.remote
      ? {
          jobLocationType: "TELECOMMUTE",
          ...(!isNonCountryLocation(job.location)
            ? {
                applicantLocationRequirements: {
                  "@type": "Country",
                  name: job.location,
                },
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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jobPostingJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link className="text-link role-back" href="/careers">
          <ArrowLeft size={16} aria-hidden="true" /> Open roles
        </Link>
        <ShareRoleButton />
      </div>
      <div className="role-layout">
        <article className="role-article">
          <JobHeaderImage url={job.headerImageUrl} />
          <div className="role-row-kicker">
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
              {formatLocation(job.location, job.remote)}
            </span>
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
          <div className="role-copy">
            <h2>About the role</h2>
            <p className="whitespace-pre-line">{job.description}</p>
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
            <strong>What happens after you apply</strong>
            <ol className="list-decimal pl-5 mt-2 space-y-1 text-sm">
              <li>Recruitment reviews your profile and submitted materials.</li>
              <li>Shortlisted candidates may be invited to Domain Calibration and credential verification.</li>
              <li>Approved hires receive an ACES Workplace onboarding email to sign agreements and start paid work.</li>
            </ol>
          </div>
        </article>
        {job.intakeForm ? <aside className="apply-panel ac-intake">
        <h2>Before you apply</h2><ul>{requirements(job.intakeForm).map(x=><li key={x}>{x}</li>)}</ul>
        {expired(job.intakeForm)?<p>Applications closed</p>:<ApplyButton adaptive jobId={id} title={job.title} signedIn={!!applicant} applied={!!application} resumeReady={!!applicant?.resumeUrl}/>}
        </aside> : applicant?.resumeUrl ? (
          <ApplyForm
            jobId={id}
            applied={Boolean(application)}
            resumeName={applicant.resumeName || "Your saved resume"}
          />
        ) : (
          <aside className="apply-panel apply-panel-guest">
            <h2>Apply for this role</h2>
            <p>
              {applicant
                ? "Upload your resume to apply with your saved profile."
                : "Log in or create a profile to apply in one click."}
            </p>
            <div className="apply-action">
              <ApplyButton
                jobId={id}
                title={job.title}
                applied={Boolean(application)}
                signedIn={Boolean(applicant)}
                resumeReady={false}
              />
            </div>
          </aside>
        )}
      </div>

      {relatedRoles.length > 0 && (
        <section className="mt-10 pt-8 border-t border-[var(--line)]" aria-labelledby="related-roles-heading">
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
                <span className="role-department">{formatRoleLabel(r.roleType)}</span>
                <strong className="text-base">{r.title}</strong>
                <span className="text-sm text-muted">
                  {formatLocation(r.location, r.remote)}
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
