import Link from "next/link";
import {
  ArrowUpRight,
  AudioLines,
  BriefcaseBusiness,
  Clock,
  CodeXml,
  Database,
  Languages,
  MapPin,
  ScanLine,
  ShieldCheck,
  Video,
  Zap,
} from "lucide-react";
import type { Job } from "@/lib/db/schema";
import { formatLocation, formatRoleLabel } from "@/lib/role-display";
import { ApplyButton } from "./apply-button";
import { RoleHourlyRates } from "./hourly-rates";
import { JobHeaderImage } from "./job-header-image";
import styles from "./job-board.module.css";

export type ListedJob = Omit<Job, "description" | "requirements" | "isActive">;

function DepartmentIcon({ department }: { department: string }) {
  const props = { size: 21, "aria-hidden": true };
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
  signedIn,
  resumeReady,
  showThumbnail = false,
}: {
  job: ListedJob;
  heading: "h2" | "h3";
  applied: boolean;
  signedIn: boolean;
  resumeReady: boolean;
  showThumbnail?: boolean;
}) {
  const roleType = formatRoleLabel(job.roleType);
  const workSetting = formatRoleLabel(job.workSetting);
  const href = `/careers/jobs/${job.id}`;
  return (
    <li className={styles.card}>
      {showThumbnail && job.headerImageUrl ? (
        <Link href={href} className={styles.thumb} aria-hidden="true" tabIndex={-1}>
          <JobHeaderImage url={job.headerImageUrl} />
        </Link>
      ) : null}
      <div className={styles.details}>
        <div className={styles.department}>
          <span className={styles.icon}>
            <DepartmentIcon department={job.department} />
          </span>
          {formatRoleLabel(job.department)}
          {job.isUrgent && (
            <span className="urgent-badge">
              <Zap size={12} aria-hidden="true" /> Urgent hiring
            </span>
          )}
        </div>
        <Heading>
          <Link href={href}>{job.title}</Link>
        </Heading>
        <div className="job-meta">
          <span>
            <MapPin size={15} aria-hidden="true" />
            {formatLocation(job.location, job.remote)}
          </span>
          <span>
            <BriefcaseBusiness size={15} aria-hidden="true" />
            {roleType}
          </span>
          {workSetting !== roleType && (
            <span>
              <Clock size={15} aria-hidden="true" />
              {workSetting}
            </span>
          )}
        </div>
        {job.summary && <p className="role-summary">{job.summary}</p>}
      </div>
      <div className={styles.actions}>
        {(job.hourlyRatePhpCents !== null ||
          job.hourlyRateUsdCents !== null) && <RoleHourlyRates job={job} />}
        <Link
          className="text-link"
          href={href}
          aria-label={`View details for ${job.title}`}
        >
          View details <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
        <ApplyButton adaptive={!!job.intakeForm}
          jobId={job.id}
          title={job.title}
          applied={applied}
          signedIn={signedIn}
          resumeReady={resumeReady}
        />
      </div>
    </li>
  );
}
