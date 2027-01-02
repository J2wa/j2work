import Link from "next/link";
import { ArrowRight, ExternalLink, Search } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import {
  queryAdminTalentBench,
  type TalentBenchStatusFilter,
} from "@/lib/admin-talent-bench";
import {
  CALIBRATION_DOMAINS,
  CALIBRATION_EXAMS,
  QUALITY_TIERS,
  QUALITY_TIER_LABELS,
  isCalibrationDomain,
  isQualityTier,
} from "@/lib/calibration-catalog";
import { AiPassportCard } from "@/components/ai-passport-card";

export const metadata = { title: "Talent bench" };
export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set<TalentBenchStatusFilter>([
  "passport_ready",
  "pod_ready",
  "pending_proof",
  "opted_in",
  "calibrated",
]);

function parseStatus(raw?: string): TalentBenchStatusFilter | undefined {
  if (!raw) return undefined;
  return VALID_STATUSES.has(raw as TalentBenchStatusFilter)
    ? (raw as TalentBenchStatusFilter)
    : undefined;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    domain?: string;
    tier?: string;
    status?: string;
  }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const q = (params.q ?? "").slice(0, 120).trim();
  const domain =
    params.domain && isCalibrationDomain(params.domain)
      ? params.domain
      : undefined;
  const tier =
    params.tier && isQualityTier(params.tier) ? params.tier : undefined;
  const status = parseStatus(params.status);

  const { summary, items } = await queryAdminTalentBench({
    q,
    domain,
    tier,
    status,
  });

  const hasFilters = Boolean(q || domain || tier || status);

  const kpis: Array<{
    label: string;
    value: number;
    href: string;
    active: boolean;
    cta: string;
  }> = [
    {
      label: "All accounts",
      value: summary.totalAccounts,
      href: "/admin/talent-bench",
      active: !status,
      cta: "Show all",
    },
    {
      label: "Passport-ready",
      value: summary.passportReadyCount,
      href: "/admin/talent-bench?status=passport_ready",
      active: status === "passport_ready",
      cta: "Filter ready",
    },
    {
      label: "Pod-ready",
      value: summary.podReadyCount,
      href: "/admin/talent-bench?status=pod_ready",
      active: status === "pod_ready",
      cta: "Filter pods",
    },
    {
      label: "Pending proofs",
      value: summary.pendingProofAccounts,
      href: "/admin/talent-bench?status=pending_proof",
      active: status === "pending_proof",
      cta: "Needs review",
    },
    {
      label: "Pool opted-in",
      value: summary.optedInCount,
      href: "/admin/talent-bench?status=opted_in",
      active: status === "opted_in",
      cta: "Filter opted in",
    },
  ];

  return (
    <div className="grid gap-6">
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Unified Careers Bench</span>
          <h1>Talent bench</h1>
          <p className="max-w-[66ch]">
            Every Careers account holder listed via their{" "}
            <strong>AI Verification Passport</strong>. Open any passport to view
            their unified profile, résumé, proofs, applications, and tiering
            controls in one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/specialists?view=proofs"
            className="button small secondary"
          >
            Domain proofs ({summary.pendingProofAccounts})
          </Link>
          <Link
            href="/admin/specialists?view=pool"
            className="button small secondary"
          >
            Quick public leads <ExternalLink size={13} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="admin-stats" aria-label="Talent bench summary">
        {kpis.map((kpi) => (
          <Link
            key={kpi.label}
            href={kpi.href}
            className={`panel admin-stat-link${kpi.active ? " is-priority" : ""}`}
          >
            <span>{kpi.label}</span>
            <strong>{kpi.value}</strong>
            <small className="admin-stat-cta">
              {kpi.cta} <ArrowRight size={13} aria-hidden="true" />
            </small>
          </Link>
        ))}
      </div>

      <form
        className="admin-filters"
        action="/admin/talent-bench"
        role="search"
        aria-label="Filter talent bench"
      >
        <label className="field flex-1 min-w-[220px]">
          <span className="sr-only">Search talent bench</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search name, email, Passport ID, skill, or language"
          />
        </label>

        <label className="field min-w-[160px]">
          <span className="sr-only">Filter by domain</span>
          <select name="domain" defaultValue={domain ?? ""}>
            <option value="">All domains</option>
            {CALIBRATION_DOMAINS.map((d) => (
              <option key={d} value={d}>
                {CALIBRATION_EXAMS[d].shortTitle}
              </option>
            ))}
          </select>
        </label>

        <label className="field min-w-[155px]">
          <span className="sr-only">Filter by standing tier</span>
          <select name="tier" defaultValue={tier ?? ""}>
            <option value="">All tiers</option>
            {QUALITY_TIERS.map((t) => (
              <option key={t} value={t}>
                {QUALITY_TIER_LABELS[t]}
              </option>
            ))}
          </select>
        </label>

        <label className="field min-w-[160px]">
          <span className="sr-only">Filter by status</span>
          <select name="status" defaultValue={status ?? ""}>
            <option value="">All statuses</option>
            <option value="passport_ready">Passport-ready</option>
            <option value="pod_ready">Pod-ready</option>
            <option value="pending_proof">Pending proof</option>
            <option value="calibrated">Calibrated+</option>
            <option value="opted_in">Pool opted-in</option>
          </select>
        </label>

        <button type="submit" className="button small">
          <Search size={14} aria-hidden="true" /> Filter
        </button>
        {hasFilters ? (
          <Link href="/admin/talent-bench" className="button small secondary">
            Clear
          </Link>
        ) : null}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>
          Showing <strong className="text-[var(--ink)]">{items.length}</strong>{" "}
          of {summary.totalAccounts} Careers account
          {summary.totalAccounts === 1 ? "" : "s"}
        </span>
        {summary.calibratedCount > 0 ? (
          <span>{summary.calibratedCount} calibrated or higher</span>
        ) : null}
      </div>

      {items.length > 0 ? (
        <div className="grid gap-3.5" aria-label="AI Verification Passport roster">
          {items.map((item) => (
            <AiPassportCard
              key={item.passport.applicantId}
              passport={item.passport}
              variant="row"
            />
          ))}
        </div>
      ) : (
        <div className="panel grid gap-3 text-center py-10">
          <h2>No Careers accounts match these filters</h2>
          <p className="text-muted">
            {hasFilters
              ? "Try broadening your search query or clearing active filters."
              : "Applicant accounts appear here automatically once candidates register."}
          </p>
          {hasFilters ? (
            <div>
              <Link href="/admin/talent-bench" className="button small secondary">
                Clear filters
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
