import { and, count, desc, eq, inArray, like, or } from "drizzle-orm";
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
import {
  domainExpertProofFiles,
  domainExpertProofs,
  domainSpecialists,
  user,
} from "@/lib/db/schema";
import { SPECIALIST_DOMAINS } from "@/lib/role-catalog";
import { formatRoleLabel } from "@/lib/role-display";
import { hasProfilePhoto } from "@/lib/assessment-gates";
import { AdminSpecialistsBench } from "@/components/admin-specialists";
import {
  AdminDomainProofs,
  type AdminDomainProofRow,
} from "@/components/admin-domain-proofs";

export const metadata = { title: "Specialist Bench & Tiering" };

function parsePodReady(raw?: string): boolean | undefined {
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return undefined;
}

const PROOF_PRIORITY = {
  pending: 0,
  needs_revision: 1,
  rejected: 2,
  approved: 3,
} as const;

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
  const view =
    params.view === "pool"
      ? "pool"
      : params.view === "proofs"
        ? "proofs"
        : "bench";
  const q = (params.q || "").slice(0, 120).trim();

  const [summary, poolTotalRow] = await Promise.all([
    getSpecialistBenchSummary(),
    db().select({ total: count() }).from(domainSpecialists),
  ]);
  const poolTotal = poolTotalRow[0].total;

  let pendingProofCount = 0;
  try {
    const pendingRows = await db()
      .select({ total: count() })
      .from(domainExpertProofs)
      .where(eq(domainExpertProofs.status, "pending"));
    pendingProofCount = pendingRows[0]?.total ?? 0;
  } catch {
    pendingProofCount = 0;
  }

  function renderTabs(active: "bench" | "pool" | "proofs") {
    return (
      <nav className="bench-view-tabs" aria-label="Specialist views">
        <Link
          href="/admin/specialists"
          className={`button small ${active === "bench" ? "" : "secondary"}`}
          aria-current={active === "bench" ? "page" : undefined}
        >
          Calibrated Bench ({summary.totalProfiles})
        </Link>
        <Link
          href="/admin/specialists?view=proofs"
          className={`button small ${active === "proofs" ? "" : "secondary"}`}
          aria-current={active === "proofs" ? "page" : undefined}
        >
          Domain Proofs ({pendingProofCount})
        </Link>
        <Link
          href="/admin/specialists?view=pool"
          className={`button small ${active === "pool" ? "" : "secondary"}`}
          aria-current={active === "pool" ? "page" : undefined}
        >
          Public Talent Pool ({poolTotal})
        </Link>
      </nav>
    );
  }

  if (view === "proofs") {
    let proofRows: AdminDomainProofRow[] = [];
    try {
      const proofs = await db()
        .select({
          id: domainExpertProofs.id,
          applicantId: domainExpertProofs.applicantId,
          applicantName: user.name,
          applicantEmail: user.email,
          applicantImage: user.image,
          applicantResumeName: user.resumeName,
          domain: domainExpertProofs.domain,
          credentialTitle: domainExpertProofs.credentialTitle,
          proofSummary: domainExpertProofs.proofSummary,
          supportingUrl: domainExpertProofs.supportingUrl,
          status: domainExpertProofs.status,
          reviewerNotes: domainExpertProofs.reviewerNotes,
          reviewedAt: domainExpertProofs.reviewedAt,
          createdAt: domainExpertProofs.createdAt,
          updatedAt: domainExpertProofs.updatedAt,
        })
        .from(domainExpertProofs)
        .innerJoin(user, eq(domainExpertProofs.applicantId, user.id))
        .orderBy(desc(domainExpertProofs.updatedAt))
        .limit(200);

      const proofIds = proofs.map((p) => p.id);
      const files =
        proofIds.length > 0
          ? await db()
              .select()
              .from(domainExpertProofFiles)
              .where(inArray(domainExpertProofFiles.proofId, proofIds))
          : [];

      proofRows = [...proofs]
        .sort((a, b) => {
          const d = PROOF_PRIORITY[a.status] - PROOF_PRIORITY[b.status];
          return d !== 0 ? d : b.updatedAt.getTime() - a.updatedAt.getTime();
        })
        .map((p) => ({
          id: p.id,
          applicantId: p.applicantId,
          applicantName: p.applicantName,
          applicantEmail: p.applicantEmail,
          hasPhoto: hasProfilePhoto(p.applicantImage),
          applicantResumeName: p.applicantResumeName,
          domain: p.domain,
          credentialTitle: p.credentialTitle,
          proofSummary: p.proofSummary,
          supportingUrl: p.supportingUrl,
          status: p.status,
          reviewerNotes: p.reviewerNotes,
          reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : null,
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
          files: files
            .filter((f) => f.proofId === p.id)
            .map((f) => ({
              id: f.id,
              proofId: f.proofId,
              fileName: f.fileName,
              mimeType: f.mimeType,
              sizeBytes: f.sizeBytes,
              createdAt: f.createdAt.toISOString(),
            })),
        }));
    } catch {
      proofRows = [];
    }

    return (
      <>
        <div className="portal-welcome">
          <div>
            <span className="eyebrow">Manual Review Queue</span>
            <h1>Domain Expert Proofs</h1>
            <p>
              Review applicant photos and supporting credentials for{" "}
              <strong>Medical &amp; Clinical</strong> and{" "}
              <strong>Legal &amp; Compliance</strong> exams before unlocking
              access. Dates shown in Manila time.
            </p>
          </div>
          {renderTabs("proofs")}
        </div>
        <AdminDomainProofs initialProofs={proofRows} />
      </>
    );
  }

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
          {renderTabs("pool")}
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
              placeholder="e.g. cardiology, PRC, contracts"
            />
          </label>
          <label className="field">
            Domain
            <select name="domain" defaultValue={poolDomain ?? ""}>
              <option value="">All domains</option>
              {SPECIALIST_DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <button className="button small" type="submit">
            Filter
          </button>
          <Link
            className="button small secondary"
            href="/admin/specialists?view=pool"
          >
            Reset
          </Link>
        </form>

        {poolRows.length === 0 ? (
          <div className="empty-state">
            <h2>No talent-pool entries match these filters</h2>
            <p>Try widening your search or clearing the domain filter.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Domain</th>
                  <th>Credential</th>
                  <th>Experience</th>
                  <th>Work setting</th>
                  <th>Portfolio</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {poolRows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.fullName}</strong>
                      <div className="text-xs text-muted">{row.email}</div>
                    </td>
                    <td>
                      {row.primaryDomain}
                      <div className="text-xs text-muted">
                        {row.specialtyDetails}
                      </div>
                    </td>
                    <td>{row.highestCredential || "—"}</td>
                    <td>{row.yearsExperience || "—"}</td>
                    <td>{formatRoleLabel(row.preferredWorkSetting)}</td>
                    <td>
                      {row.portfolioUrl ? (
                        <a
                          href={row.portfolioUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-link inline-flex items-center gap-1"
                        >
                          Link <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      {row.updatedAt.toLocaleString("en-PH", {
                        dateStyle: "medium",
                        timeZone: "Asia/Manila",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </>
    );
  }

  const domainFilter =
    params.domain && isCalibrationDomain(params.domain)
      ? params.domain
      : undefined;
  const tierFilter =
    params.quality_tier && isQualityTier(params.quality_tier)
      ? params.quality_tier
      : undefined;
  const shiftFilter =
    params.shift_availability && isShiftAvailability(params.shift_availability)
      ? params.shift_availability
      : undefined;
  const podReadyFilter = parsePodReady(params.pod_ready);

  const specialists = await querySpecialistBench({
    q: q || undefined,
    domain: domainFilter,
    qualityTier: tierFilter,
    shiftAvailability: shiftFilter,
    podReady: podReadyFilter,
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
        {renderTabs("bench")}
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
          {CALIBRATION_DOMAINS.map((dom) => (
            <Link
              key={dom}
              href={`/admin/specialists?domain=${dom}&pod_ready=true`}
              className="bench-domain-pill"
            >
              <span>{CALIBRATION_EXAMS[dom].shortTitle}</span>
              <strong>{summary.podReadyByDomain[dom]}</strong>
            </Link>
          ))}
        </div>
      </div>

      {/* Filters */}
      <form className="admin-filters" action="/admin/specialists">
        <label className="field">
          Search name, email, or credential
          <input
            name="q"
            defaultValue={q}
            placeholder="e.g. PRC MD, Maria, attorney"
          />
        </label>
        <label className="field">
          Domain
          <select name="domain" defaultValue={domainFilter ?? ""}>
            <option value="">All domains</option>
            {CALIBRATION_DOMAINS.map((d) => (
              <option key={d} value={d}>
                {CALIBRATION_EXAMS[d].shortTitle}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Quality tier
          <select name="quality_tier" defaultValue={tierFilter ?? ""}>
            <option value="">All tiers</option>
            {QUALITY_TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {QUALITY_TIER_LABELS[tier]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Shift availability
          <select name="shift_availability" defaultValue={shiftFilter ?? ""}>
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
              podReadyFilter === undefined ? "" : String(podReadyFilter)
            }
          >
            <option value="">All</option>
            <option value="true">Pod-Ready only</option>
            <option value="false">Not Pod-Ready</option>
          </select>
        </label>
        <button className="button small" type="submit">
          Apply filters
        </button>
        <Link className="button small secondary" href="/admin/specialists">
          Reset
        </Link>
      </form>

      <AdminSpecialistsBench specialists={specialists} />
    </>
  );
}
