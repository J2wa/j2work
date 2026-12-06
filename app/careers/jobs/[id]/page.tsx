import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowLeft, Briefcase, Clock, MapPin, Zap } from "lucide-react";
import { JobHeaderImage } from "@/components/job-header-image";
import { RoleHourlyRates } from "@/components/hourly-rates";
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
    title: `${job.title} — ACES Careers`,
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
  const roleType = formatRoleLabel(job.roleType);
  const workSetting = formatRoleLabel(job.workSetting);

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
    title: job.title,
    description: `${job.description}\n\nRequirements:\n${job.requirements}`,
    datePosted: job.createdAt.toISOString().slice(0, 10),
    employmentType: mapEmploymentType(job.workSetting),
    directApply: true,
    hiringOrganization: {
      "@type": "Organization",
      name: "ACES Intelligence",
      sameAs: "https://acesintelligence.xyz",
      logo: "https://careers.acesintelligence.xyz/aces-logo.svg",
    },
    ...(job.remote
      ? {
          jobLocationType: "TELECOMMUTE",
          applicantLocationRequirements: {
            "@type": "Country",
            name: job.location || "Philippines",
          },
        }
      : {
          jobLocation: {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressLocality: job.location || "Manila",
              addressCountry: "PH",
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
      <Link className="text-link role-back" href="/careers">
        <ArrowLeft size={16} aria-hidden="true" /> Open roles
      </Link>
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
        </article>
        {applicant?.resumeUrl ? (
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
    </>
  );
}
