import Link from "next/link";
import {
  ArrowUpRight,
  AudioLines,
  BriefcaseBusiness,
  CodeXml,
  Database,
  Languages,
  MapPin,
  Scale,
  ScanEye,
  ScanLine,
  ShieldCheck,
  Stethoscope,
  Video,
  Zap,
} from "lucide-react";
import type { CalibrationDomain } from "@/lib/calibration-catalog";
import type { Job } from "@/lib/db/schema";
import {
  classifyOpportunity,
  extractMaterialConditions,
  extractWorkType,
  formatCleanLocation,
  formatCompensationSummary,
  formatLanguagesSummary,
  oneSentenceSummary,
} from "@/lib/role-metadata";
import { isDomainProofRequired } from "@/lib/assessment-gates";
import { requiredVariety } from "@/lib/verification/projects";
import { ApplyButton } from "./apply-button";
import { RoleHourlyRates } from "./hourly-rates";
import { JobHeaderImage } from "./job-header-image";
import styles from "./job-board.module.css";

export type ListedJob = Omit<Job, "description" | "requirements" | "isActive">;

function DepartmentIcon({ department }: { department: string }) {
  const props = { size: 20, "aria-hidden": true };
  if (/medical|clinical|health/i.test(department)) return <Stethoscope {...props} />;
  if (/legal|compliance|\blaw\b/i.test(department)) return <Scale {...props} />;
  if (/vlm|multimodal|vision/i.test(department)) return <ScanEye {...props} />;
  if (/quality|\bqa\b/i.test(department)) return <ShieldCheck {...props} />;
  if (/speech|audio|voice/i.test(department)) return <AudioLines {...props} />;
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
}) {
  const href = `/careers/jobs/${job.id}`;
  const opportunity = classifyOpportunity(job);
  const languageSummary = formatLanguagesSummary(job, 4);
  const cleanLocation = formatCleanLocation(
    job.eligibleCountry?.trim() || job.location,
    job.remote,
  );
  const workType = extractWorkType(job);
  const summarySentence = oneSentenceSummary(job.summary);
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
      <div className={styles.details}>
        <div className={styles.department}>
          <span className={styles.icon}>
            <DepartmentIcon department={job.department} />
          </span>
          <span
            className={styles.opportunityBadge}
            data-category={opportunity.category}
          >
            {opportunity.label}
          </span>
          {assessmentTrack && isDomainProofRequired(assessmentTrack) ? (
            <span className={styles.gateBadge} data-gate="proof">
              Domain proof · 24–48h
            </span>
          ) : assessmentTrack ? (
            <span className={styles.gateBadge} data-gate="skill">
              Instant skill track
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
        <Heading>
          <Link href={href} onClick={onOpenRole}>
            {job.title}
          </Link>
        </Heading>
        <div className="job-meta">
          <span>
            <MapPin size={15} aria-hidden="true" />
            {cleanLocation}
          </span>
          {languageSummary && (
            <span>
              <Languages size={15} aria-hidden="true" />
              {languageSummary}
            </span>
          )}
          {workType && workType.toLowerCase() !== opportunity.label.toLowerCase() && (
            <span>
              <BriefcaseBusiness size={15} aria-hidden="true" />
              {workType}
            </span>
          )}
        </div>
        {summarySentence && <p className="role-summary">{summarySentence}</p>}
      </div>
      <div className={styles.actions}>
        <RoleHourlyRates job={job} />
        <div className={styles.actionButtons}>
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
          <Link
            className="text-link"
            href={href}
            onClick={onOpenRole}
            aria-label={`View details for ${job.title}`}
          >
            View details <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </li>
  );
}
