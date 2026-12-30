import { and, count, desc, eq, like, or } from "drizzle-orm";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import {
  getSpecialistBenchSummary,
  querySpecialistBench,
} from "@/lib/admin-specialists";
import {
  CALIBRATION_DOMAINS,
  CALIBRATION_EXAMS,
  QUALITY_TIERS,
  QUALITY_TIER_LABELS,
  SHIFT_AVAILABILITIES,
  SHIFT_LABELS,
  isCalibrationDomain,
  isQualityTier,
  isShiftAvailability,
} from "@/lib/calibration-catalog";
import { db } from "@/lib/db";
import { domainSpecialists } from "@/lib/db/schema";
import { SPECIALIST_DOMAINS } from "@/lib/role-catalog";
import { formatRoleLabel } from "@/lib/role-display";
import { AdminSpecialistsBench } from "@/components/admin-specialists";

export const metadata = { title: "Specialist Bench & Tiering" };

function parsePodReady(raw?: string): boolean | undefined {
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return undefined;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    q?: string;
    domain?: string;
    quality_tier?: string;
    shift_availability?: string;
    pod_ready?: string;
  }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const view = params.view === "pool" ? "pool" : "bench";
  const q = (params.q || "").slice(0, 120).trim();

  const [summary, poolTotalRow] = await Promise.all([
    getSpecialistBenchSummary(),
    db().select({ total: count() }).from(domainSpecialists),
  ]);
  const poolTotal = poolTotalRow[0].total;

  if (view === "pool") {
    const poolDomain = SPECIALIST_DOMAINS.find((d) => d === params.domain);
    const poolWhere = and(
      poolDomain ? eq(domainSpecialists.primaryDomain, poolDomain) : undefined,
      q
        ? or(
            like(domainSpecialists.fullName, `%${q}%`),
            like(domainSpecialists.email, `%${q}%`),
            like(domainSpecialists.specialtyDetails, `%${q}%`),
          )
        : undefined,
    );
    const [poolRows, filteredTotal] = await Promise.all([
      db()
        .select()
        .from(domainSpecialists)
        .where(poolWhere)
        .orderBy(desc(domainSpecialists.updatedAt))
        .limit(100),
      db().select({ total: count() }).from(domainSpecialists).where(poolWhere),
    ]);

    return (
      <>
        <div className="portal-welcome">
          <div>
            <span className="eyebrow">Specialist Operations</span>
            <h1>Specialist Bench &amp; Talent Pool</h1>
            <p>
              {filteredTotal[0].total} public talent-pool{" "}
              {filteredTotal[0].total === 1 ? "expression" : "expressions"} ·
              Dates shown in Manila time
            </p>
          </div>
          <nav className="bench-view-tabs" aria-label="Specialist views">
            <Link href="/admin/specialists" className="button small secondary">
              Calibrated Bench ({summary.totalProfiles})
            </Link>
            <Link
              href="/admin/specialists?view=pool"
              className="button small"
              aria-current="page"
            >
              Public Talent Pool ({poolTotal})
            </Link>
          </nav>
        </div>

        <div className="scope-banner" role="region" aria-label="Current audience scope">
          <div>
            <span className="status-badge">Scope: Quick specialist registrations</span>
            <p className="mt-1">
              Public talent-pool forms submitted without a full Careers account.
            </p>
          </div>
          <Link className="text-link" href="/admin/network">
            Opted-in talent directory →
          </Link>
        </div>

        <form className="admin-filters" action="/admin/specialists">
          <input type="hidden" name="view" value="pool" />
          <label className="field">
            Search name, email, or specialty
            <input
              name="q"
              defaultValue={q}
              placeholder="Name, email, license, or skill"
            />
          </label>
          <label className="field">
            Domain
            <select name="domain" defaultValue={poolDomain || ""}>
              <option value="">All domains</option>
              {SPECIALIST_DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <button className="button">Search</button>
          <Link className="text-link" href="/admin/specialists?view=pool">
            Clear
          </Link>
        </form>

        {poolRows.length ? (
          <div className="admin-table">
            <table>
              <caption className="sr-only">
                Domain specialist talent pool entries
              </caption>
              <thead>
                <tr>
                  {["Specialist", "Domain & specialty", "Experience", "Notes"].map(
                    (h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {poolRows.map((s) => (
                  <tr key={s.id}>
                    <td data-label="Specialist">
                      <strong>{s.fullName}</strong>
                      <span>{s.email}</span>
                      {s.portfolioUrl && (
                        <a
                          className="text-link mt-1"
                          href={s.portfolioUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Profile link{" "}
                          <ExternalLink size={13} aria-hidden="true" />
                        </a>
                      )}
                    </td>
                    <td data-label="Domain & specialty">
                      <span className="status-badge">{s.primaryDomain}</span>
                      <strong className="mt-2">{s.specialtyDetails}</strong>
                      {s.highestCredential && <span>{s.highestCredential}</span>}
                    </td>
                    <td data-label="Experience">
                      <strong>{s.yearsExperience}</strong>
                      <span>{formatRoleLabel(s.preferredWorkSetting)}</span>
                      <span>
                        {s.updatedAt.toLocaleDateString("en-PH", {
                          dateStyle: "medium",
                          timeZone: "Asia/Manila",
                        })}
                      </span>
                    </td>
                    <td data-label="Notes">
                      <span>{s.availabilityNotes || "—"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <h2>No talent pool entries found</h2>
            <p>
              Domain specialists who submit the public talent pool form on the
              careers home page will appear here.
            </p>
          </div>
        )}
      </>
    );
  }

  const domain = isCalibrationDomain(params.domain) ? params.domain : undefined;
  const qualityTier = isQualityTier(params.quality_tier)
    ? params.quality_tier
    : undefined;
  const shiftAvailability = isShiftAvailability(params.shift_availability)
    ? params.shift_availability
    : undefined;
  const podReady = parsePodReady(params.pod_ready);

  const specialists = await querySpecialistBench({
    q,
    domain,
    qualityTier,
    shiftAvailability,
    podReady,
  });

  const stats = [
    ["Total Calibrated", summary.totalCalibrated],
    ["Verified Specialists", summary.verifiedSpecialists],
    ["Senior Adjudicators", summary.seniorAdjudicators],
    ["Pod-Ready Total", summary.podReadyTotal],
    ["Pod-Ready Manila Overnight", summary.podReadyManilaOvernight],
  ] as const;

  return (
    <>
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Specialist Operations · &lt;48h Pod Assembly</span>
          <h1>Specialist Bench &amp; Tiering</h1>
          <p>
            Review domain calibration scores, inspect written adjudication
            rationales, verify credentials &amp; NDAs, and filter Pod-Ready
            specialists by practice and shift.
          </p>
        </div>
        <nav className="bench-view-tabs" aria-label="Specialist views">
          <Link
            href="/admin/specialists"
            className="button small"
            aria-current="page"
          >
            Calibrated Bench ({summary.totalProfiles})
          </Link>
          <Link
            href="/admin/specialists?view=pool"
            className="button small secondary"
          >
            Public Talent Pool ({poolTotal})
          </Link>
        </nav>
      </div>

      <div className="scope-banner" role="region" aria-label="Current audience scope">
        <div>
          <span className="status-badge">Scope: Calibrated specialist bench</span>
          <p className="mt-1">
            Specialists who completed domain calibration assessments.
          </p>
        </div>
        <Link className="text-link" href="/admin/network">
          Opted-in talent directory →
        </Link>
      </div>

      {/* Overview Stats */}
      <div className="admin-stats">
        {stats.map(([label, value]) => (
          <div className="panel" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      {/* Pod-Ready by Domain Strip */}
      <div className="panel bench-domain-strip">
        <div className="bench-domain-strip-head">
          <strong>Pod-Ready Bench by Practice</strong>
          <span>
            {summary.pendingReviewAttempts} attempt
            {summary.pendingReviewAttempts === 1 ? "" : "s"} awaiting review
          </span>
        </div>
        <div className="bench-domain-pills">
          {CALIBRATION_DOMAINS.map((key) => (
            <Link
              key={key}
              href={`/admin/specialists?domain=${key}&pod_ready=true`}
              className="bench-domain-pill"
            >
              <span>{CALIBRATION_EXAMS[key].shortTitle}</span>
              <strong>{summary.podReadyByDomain[key]} pod-ready</strong>
            </Link>
          ))}
        </div>
      </div>

      {/* Filters */}
      <form className="admin-filters" action="/admin/specialists">
        <label className="field">
          Search specialist
          <input
            name="q"
            defaultValue={q}
            placeholder="Name, email, or credential (e.g., PRC MD, CPA)"
          />
        </label>
        <label className="field">
          Domain
          <select name="domain" defaultValue={domain || ""}>
            <option value="">All practices</option>
            {CALIBRATION_DOMAINS.map((d) => (
              <option key={d} value={d}>
                {CALIBRATION_EXAMS[d].shortTitle}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Quality tier
          <select name="quality_tier" defaultValue={qualityTier || ""}>
            <option value="">All tiers</option>
            {QUALITY_TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {QUALITY_TIER_LABELS[tier]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Shift
          <select
            name="shift_availability"
            defaultValue={shiftAvailability || ""}
          >
            <option value="">All shifts</option>
            {SHIFT_AVAILABILITIES.map((shift) => (
              <option key={shift} value={shift}>
                {SHIFT_LABELS[shift]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Pod readiness
          <select
            name="pod_ready"
            defaultValue={
              podReady === true ? "true" : podReady === false ? "false" : ""
            }
          >
            <option value="">All statuses</option>
            <option value="true">Pod-Ready only</option>
            <option value="false">Not yet Pod-Ready</option>
          </select>
        </label>
        <button className="button">Filter bench</button>
        <Link className="text-link" href="/admin/specialists">
          Clear
        </Link>
      </form>

      <AdminSpecialistsBench specialists={specialists} />
    </>
  );
}
