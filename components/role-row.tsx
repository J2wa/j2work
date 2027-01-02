import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  Headphones,
  Laptop,
  Film,
  Clock,
  AudioLines,
  BriefcaseBusiness,
  CodeXml,
  Database,
  Languages,
  MapPin,
  ScanLine,
  ShieldCheck,
  Video,
  Zap,
} from "lucide-react";
import type { CalibrationDomain } from "@/lib/calibration-catalog";
import type { Job } from "@/lib/db/schema";
import {
  classifyOpportunity,
  extractMaterialConditions,
  extractWorkType,
  formatCompensationSummary,
  formatLanguagesSummary,
} from "@/lib/role-metadata";
import { isDomainProofRequired } from "@/lib/assessment-gates";
import { requiredVariety } from "@/lib/verification/projects";
import { ApplyButton } from "./apply-button";
import { locations, roleTime } from "@/lib/role-discovery";
import { JobHeaderImage } from "./job-header-image";
import styles from "./job-board.module.css";

export type ListedJob = Omit<Job, "description" | "requirements" | "isActive">;

function DepartmentIcon({ department }: { department: string }) {
  const props = { size: 32, "aria-hidden": true };
  if (/english audio evaluator|music/i.test(department))
    return <Headphones {...props} />;
  if (/video|image|visual/i.test(department)) return <Film {...props} />;
  if (/speech|audio|voice/i.test(department)) return <AudioLines {...props} />;
  if (/quality|\bqa\b/i.test(department)) return <ShieldCheck {...props} />;

  if (/language|linguist/i.test(department)) return <Languages {...props} />;
  if (/video|media/i.test(department)) return <Video {...props} />;
  if (/engineer|software/i.test(department)) return <CodeXml {...props} />;
  if (/annotation|evaluation/i.test(department)) return <ScanLine {...props} />;
  if (/data/i.test(department)) return <Database {...props} />;
  return <BriefcaseBusiness {...props} />;
}

export function RoleRow({
  job,
  heading: Heading,
  applied,
  applicationId,
  signedIn,
  resumeReady,
  resumeName,
  userId,
  passedDomains = [],
  cardRevision = "",
  showThumbnail = false,
  onOpenRole,
  saved,
  onSave,
  related,
}: {
  job: ListedJob;
  heading: "h2" | "h3";
  applied: boolean;
  applicationId?: string | null;
  signedIn: boolean;
  resumeReady: boolean;
  resumeName?: string;
  userId?: string | null;
  passedDomains?: CalibrationDomain[];
  cardRevision?: string;
  showThumbnail?: boolean;
  onOpenRole?: () => void;
  saved: boolean;
  onSave: () => void;
  related?: React.ReactNode;
}) {
  const href = `/careers/jobs/${job.id}`;
  const opportunity = classifyOpportunity(job);
  const languageSummary = formatLanguagesSummary(job, 4);
  const cleanLocation = locations(job).join(", ");
  const hours = roleTime(job);
  const tone = /english audio evaluator|music/i.test(job.title)
    ? "purple"
    : /video|image|visual/i.test(job.title)
      ? "green"
      : "blue";
  const workType = extractWorkType(job);
  const compensation = formatCompensationSummary(job);
  const materialConditions = extractMaterialConditions(job);
  const adaptive = Boolean(job.intakeForm);
  const resumeRequired = job.intakeForm
    ? job.intakeForm.resume === "required"
    : true;
  const assessmentTrack = job.intakeForm?.assessment || null;
  const assessmentPassed = Boolean(
    assessmentTrack && passedDomains.includes(assessmentTrack),
  );
  const intakeVersion = job.intakeForm
    ? JSON.stringify(job.intakeForm)
    : undefined;
  const paySummary = compensation.primary
    ? [compensation.primary, compensation.secondary].filter(Boolean).join(" · ")
    : compensation.fallback;

  return (
    <li className={styles.card}>
      {showThumbnail && job.headerImageUrl ? (
        <JobHeaderImage
          url={job.headerImageUrl}
          href={href}
          frameClassName={styles.thumb}
        />
      ) : null}
      <span className={styles.icon} data-tone={tone}>
        <DepartmentIcon department={job.title + " " + job.department} />
      </span>
      <div className={styles.details}>
        <Heading>
          <Link id={"role-" + job.id} href={href} onClick={onOpenRole}>
            {job.title}
          </Link>
        </Heading>
        <div className={styles.meta}>
          {cleanLocation && (
            <span>
              <MapPin size={16} aria-hidden="true" />
              {cleanLocation}
            </span>
          )}
          <span>
            <Laptop size={16} aria-hidden="true" />
            {job.remote ? "Remote" : "On site"}
          </span>
          {hours && (
            <span>
              <Clock size={15} aria-hidden="true" />
              {hours}
            </span>
          )}
          {languageSummary && !requiredVariety(job.id) && (
            <span>
              <Languages size={16} aria-hidden="true" />
              {languageSummary}
            </span>
          )}
          {showThumbnail && <span>{workType}</span>}
          {opportunity.category !== "open_role" &&
            opportunity.category !== "hiring_now" && (
              <span className={styles.gateBadge}>{opportunity.label}</span>
            )}
          {assessmentTrack && isDomainProofRequired(assessmentTrack) ? (
            <span className={styles.gateBadge} data-gate="proof">
              Domain proof · 24–48h
            </span>
          ) : assessmentTrack ? (
            <span className={styles.gateBadge} data-gate="skill">
              Skills assessment
            </span>
          ) : requiredVariety(job.id) && !applied ? (
            <span className={styles.gateBadge} data-gate="voice">
              Voice verification
            </span>
          ) : null}
          {job.isUrgent && (
            <span className="urgent-badge">
              <Zap size={12} aria-hidden="true" /> Urgent hiring
            </span>
          )}
        </div>
        <div className={styles.pay}>
          {compensation.primary ? (
            <strong>{paySummary}</strong>
          ) : compensation.basis === "pending" &&
            !opportunity.isSupplier &&
            /^(?:Project terms|Payment terms|Contributor rates and acceptance terms) (?:are|will be) shared before you accept an assignment\.$/.test(
              paySummary ?? "",
            ) ? (
            "Rate shared before you accept"
          ) : (
            paySummary
          )}
        </div>
        {showThumbnail && <p>{job.summary}</p>}
        {related}
      </div>
      <button
        type="button"
        className={styles.bookmark}
        aria-pressed={saved}
        onClick={onSave}
        aria-label={`Save ${job.title}`}
        title={saved ? "Remove saved role" : "Save role in this browser"}
      >
        <Bookmark
          size={21}
          fill={saved ? "currentColor" : "none"}
          aria-hidden="true"
        />
      </button>
      <div className={styles.actionButtons}>
        <Link
          className={styles.viewRole}
          href={href}
          onClick={onOpenRole}
          aria-label={`View role for ${job.title}`}
        >
          View role <ArrowRight size={18} aria-hidden="true" />
        </Link>
        {(signedIn || applied || showThumbnail || opportunity.isSupplier) && (
          <ApplyButton
            adaptive={adaptive}
            isSupplier={opportunity.isSupplier}
            jobId={job.id}
            title={job.title}
            applied={applied}
            applicationId={applicationId}
            signedIn={signedIn}
            resumeRequired={resumeRequired}
            resumeReady={resumeReady}
            resumeName={resumeName}
            userId={userId}
            intakeVersion={intakeVersion}
            cardRevision={cardRevision}
            assessmentTrack={assessmentTrack}
            assessmentPassed={assessmentPassed}
            paySummary={paySummary}
            opportunityLabel={opportunity.label}
            materialConditions={materialConditions}
            surface="card"
          />
        )}
      </div>
    </li>
  );
}
