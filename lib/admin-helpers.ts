import { defaultForm, type FormSpec } from "./intake";
import {
  formatCompensationSummary,
  type JobTextFields,
  type RateFields,
} from "./role-metadata";

export interface DomainCountEntry {
  key: string;
  shortTitle: string;
  count: number;
}

export interface SpecialistBenchSummaryDisplay {
  activeDomains: DomainCountEntry[];
  emptyDomains: Array<{ key: string; shortTitle: string }>;
  emptySummary: string | null;
}

function formatList(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

export function getOverdueReviewCutoff(days = 5): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export function summarizeSpecialistBench(
  podReadyByDomain: Record<string, number>,
  domains: Array<{ key: string; shortTitle: string }>,
): SpecialistBenchSummaryDisplay {
  const activeDomains: DomainCountEntry[] = [];
  const emptyDomains: Array<{ key: string; shortTitle: string }> = [];

  for (const domain of domains) {
    const count = Number(podReadyByDomain[domain.key] ?? 0);
    if (count > 0) {
      activeDomains.push({ ...domain, count });
    } else {
      emptyDomains.push(domain);
    }
  }

  const emptySummary =
    emptyDomains.length > 0
      ? `0 pod-ready in ${formatList(emptyDomains.map((d) => d.shortTitle))}`
      : null;

  return { activeDomains, emptyDomains, emptySummary };
}

function manilaDateString(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function parseIsoDateUtcMidnight(isoDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const ts = Date.UTC(y, m - 1, d);
  const check = new Date(ts);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return ts;
}

export interface ExpiringJobsSummary {
  expired: Array<{ id: string; title: string; deadline: string }>;
  expiringSoon: Array<{
    id: string;
    title: string;
    deadline: string;
    daysRemaining: number;
  }>;
}

export function findExpiringActiveJobs(
  activeJobs: Array<{
    id: string;
    title: string;
    intakeForm?: FormSpec | null;
  }>,
  now: Date = new Date(),
  windowDays = 7,
): ExpiringJobsSummary {
  const todayIso = manilaDateString(now);
  const todayTs = parseIsoDateUtcMidnight(todayIso);
  const expired: ExpiringJobsSummary["expired"] = [];
  const expiringSoon: ExpiringJobsSummary["expiringSoon"] = [];

  if (todayTs === null) {
    return { expired, expiringSoon };
  }

  const msPerDay = 24 * 60 * 60 * 1000;

  for (const job of activeJobs) {
    const deadline = job.intakeForm?.deadline?.trim() ?? "";
    if (!deadline) continue;
    const deadlineTs = parseIsoDateUtcMidnight(deadline);
    if (deadlineTs === null) continue;
    const daysRemaining = Math.round((deadlineTs - todayTs) / msPerDay);
    if (daysRemaining < 0) {
      expired.push({ id: job.id, title: job.title, deadline });
    } else if (daysRemaining <= windowDays) {
      expiringSoon.push({
        id: job.id,
        title: job.title,
        deadline,
        daysRemaining,
      });
    }
  }

  expired.sort((a, b) => a.deadline.localeCompare(b.deadline));
  expiringSoon.sort((a, b) => a.daysRemaining - b.daysRemaining);

  return { expired, expiringSoon };
}

export function hasCustomIntakeForm(spec: FormSpec | null | undefined): boolean {
  if (!spec) return false;
  const base = defaultForm(spec.path);
  if (
    spec.resume !== base.resume ||
    spec.sample !== base.sample ||
    spec.credentials !== base.credentials ||
    spec.document !== base.document ||
    spec.documentLabel.trim() !== base.documentLabel ||
    spec.expertise.trim() !== base.expertise ||
    spec.language.trim() !== base.language ||
    spec.equipment.trim() !== base.equipment ||
    spec.eligibility.trim() !== base.eligibility ||
    spec.minYears !== base.minYears ||
    spec.headcount !== base.headcount ||
    spec.deadline.trim() !== base.deadline ||
    spec.assessment !== base.assessment
  ) {
    return true;
  }
  if (spec.questions.length > 0) {
    return true;
  }
  return false;
}

export interface JobPublishWarning {
  id: string;
  code:
    | "missing_compensation"
    | "expired_deadline"
    | "ambiguous_date"
    | "broken_artwork";
  severity: "warning" | "error";
  title: string;
  detail: string;
}

const AMBIGUOUS_DATE_PATTERNS: RegExp[] = [
  /\b(?:this|next)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month)\b/gi,
  /\bby\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|end\s+of\s+(?:the\s+)?(?:week|month))\b/gi,
  /\b(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01])(?!\/\d{4})\b/g,
  /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?!\s*,?\s*\d{4})\b/gi,
];

function findAmbiguousDates(text: string): string[] {
  const matches = new Set<string>();
  for (const pattern of AMBIGUOUS_DATE_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const snippet = m[0].trim();
      if (snippet) matches.add(snippet);
      if (matches.size >= 3) break;
    }
    if (matches.size >= 3) break;
  }
  return [...matches];
}

export function auditJobBeforePublish(
  job: RateFields & JobTextFields & { headerImageUrl?: string | null },
  imageState: "none" | "loading" | "loaded" | "error",
  now: Date = new Date(),
): JobPublishWarning[] {
  const warnings: JobPublishWarning[] = [];

  if (job.headerImageUrl?.trim() && imageState === "error") {
    warnings.push({
      id: "broken_artwork",
      code: "broken_artwork",
      severity: "error",
      title: "Header artwork could not load",
      detail:
        "The uploaded header image failed to load in this preview. Remove or replace it so applicants don't see missing artwork.",
    });
  }

  const compensation = formatCompensationSummary(job);
  if (compensation.basis === "pending") {
    warnings.push({
      id: "missing_compensation",
      code: "missing_compensation",
      severity: "warning",
      title: "Missing compensation context",
      detail:
        "No hourly rate or per-unit pay terms were found. Add PHP/USD hourly rates or describe how work is paid (for example, per accepted recording or project).",
    });
  }

  const deadline = job.intakeForm?.deadline?.trim() ?? "";
  if (deadline) {
    const todayTs = parseIsoDateUtcMidnight(manilaDateString(now));
    const deadlineTs = parseIsoDateUtcMidnight(deadline);
    if (todayTs !== null && deadlineTs !== null && deadlineTs < todayTs) {
      warnings.push({
        id: "expired_deadline",
        code: "expired_deadline",
        severity: "error",
        title: "Application deadline has passed",
        detail: `The configured Manila deadline (${deadline}) is earlier than today. Update or clear it before publishing an active role.`,
      });
    }
  }

  const combinedText = [job.summary, job.description, job.requirements]
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join("\n");
  if (combinedText) {
    const ambiguous = findAmbiguousDates(combinedText);
    if (ambiguous.length > 0) {
      warnings.push({
        id: "ambiguous_date",
        code: "ambiguous_date",
        severity: "warning",
        title: "Ambiguous date phrasing found",
        detail: `Found ${ambiguous.map((s) => `"${s}"`).join(", ")} without an explicit year or timezone. Clarify with a full date (e.g. Jan 15, 2027 PHT) or set the Deadline field.`,
      });
    }
  }

  return warnings;
}

export interface BatchApplicantInput {
  applicantId: string;
  applicantName: string;
  applicationId?: string | null;
}

export interface BatchOnboardingResultRow {
  applicantId?: string;
  status?: string;
  mailState?: string | null;
  mailError?: string | null;
  error?: string | null;
}

export interface BatchOnboardingResponseInput {
  invited?: number;
  assignedExisting?: number;
  agreementRequested?: number;
  employeeReviews?: number;
  failed?: number;
  results?: BatchOnboardingResultRow[];
}

export interface BatchOnboardingPreviewItem {
  applicantId: string;
  fullName?: string;
  email?: string;
  eligible?: boolean;
  blockers?: string[];
}

export interface BatchSkippedEntry {
  applicantId: string;
  applicantName: string;
  reasons: string[];
}

export interface BatchFailedEntry {
  applicantId: string;
  applicantName: string;
  applicationId?: string | null;
  reason: string;
}

export interface BatchOnboardingOutcome {
  invited: number;
  assignedExisting: number;
  agreementRequested: number;
  employeeReviews: number;
  succeededCount: number;
  skipped: BatchSkippedEntry[];
  failed: BatchFailedEntry[];
  reportedFailedCount: number;
  hasIssues: boolean;
}

export function summarizeBatchOnboardingOutcome(
  response: BatchOnboardingResponseInput,
  batchList: BatchApplicantInput[],
  previewItems?: BatchOnboardingPreviewItem[],
): BatchOnboardingOutcome {
  const byId = new Map(batchList.map((a) => [a.applicantId, a]));
  const invited = Number(response.invited ?? 0);
  const assignedExisting = Number(response.assignedExisting ?? 0);
  const agreementRequested = Number(response.agreementRequested ?? 0);
  const employeeReviews = Number(response.employeeReviews ?? 0);
  const reportedFailedCount = Number(response.failed ?? 0);

  const skipped: BatchSkippedEntry[] = [];
  if (Array.isArray(previewItems)) {
    for (const item of previewItems) {
      if (item.blockers && item.blockers.length > 0) {
        const known = byId.get(item.applicantId);
        skipped.push({
          applicantId: item.applicantId,
          applicantName: item.fullName || known?.applicantName || item.applicantId,
          reasons: item.blockers,
        });
      }
    }
  }

  const failed: BatchFailedEntry[] = [];
  if (Array.isArray(response.results)) {
    for (const row of response.results) {
      const mailFailed =
        row.mailState === "failed" ||
        (row.status === "invited" &&
          row.mailState != null &&
          row.mailState !== "sent" &&
          row.mailState !== "mock_sent");
      const isFailure =
        row.status === "failed" ||
        Boolean(row.error) ||
        Boolean(row.mailError) ||
        mailFailed;
      if (!isFailure) continue;
      const applicantId = row.applicantId ?? "";
      const known = applicantId ? byId.get(applicantId) : undefined;
      failed.push({
        applicantId,
        applicantName: known?.applicantName || applicantId || "Unknown recipient",
        applicationId: known?.applicationId ?? null,
        reason:
          row.error ||
          row.mailError ||
          (row.mailState ? `Email status: ${row.mailState}` : "Delivery failed"),
      });
    }
  }

  const succeededCount =
    invited + assignedExisting + agreementRequested + employeeReviews;
  const hasIssues =
    skipped.length > 0 || failed.length > 0 || reportedFailedCount > 0;

  return {
    invited,
    assignedExisting,
    agreementRequested,
    employeeReviews,
    succeededCount,
    skipped,
    failed,
    reportedFailedCount: Math.max(reportedFailedCount, failed.length),
    hasIssues,
  };
}
