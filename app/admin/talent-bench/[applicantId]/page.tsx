import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { getUnifiedTalentProfile } from "@/lib/admin-talent-bench";
import { CALIBRATION_EXAMS } from "@/lib/calibration-catalog";
import { formatRoleLabel } from "@/lib/role-display";
import { statusLabels, type applicationStatuses } from "@/lib/validation";
import { AiPassportCard } from "@/components/ai-passport-card";
import { SpecialistReviewPanel } from "@/components/admin-specialists";

export const metadata = { title: "Unified Talent Profile" };
export const dynamic = "force-dynamic";

function formatManilaDate(iso: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  });
}

function proofStatusTone(status: string) {
  if (status === "approved") return "shortlisted";
  if (status === "rejected") return "not_selected";
  if (status === "needs_revision") return "reviewing";
  return "attempt-needs_review";
}

export default async function Page({
  params,
}: {
  params: Promise<{ applicantId: string }>;
}) {
  await requireAdmin();
  const { applicantId } = await params;
  const profile = await getUnifiedTalentProfile(applicantId);
  if (!profile) notFound();

  const { passport } = profile;
  const isPdfResume = Boolean(
    passport.resumeName && /\.pdf$/i.test(passport.resumeName),
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/admin/talent-bench" className="text-link">
            <ArrowLeft size={15} aria-hidden="true" /> Talent bench
          </Link>
          <span
            className="status-badge"
            style={{
              fontFamily:
                "var(--font-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
            }}
          >
            {passport.passportNumber}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/specialists?view=proofs"
            className="button small secondary"
          >
            Open proof workbench
          </Link>
        </div>
      </div>

      {/* Full Interactive AI Verification Passport Booklet */}
      <AiPassportCard passport={passport} variant="booklet" showPhoto />

      {/* 1. Account, Contact, Availability & Résumé */}
      <section
        className="panel grid gap-4"
        aria-labelledby="unified-account-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="eyebrow">01 · Account &amp; Availability</span>
            <h2 id="unified-account-heading" className="m-0">
              Contact, schedule &amp; résumé
            </h2>
          </div>
          <span
            className={`status-badge ${
              passport.talentPoolOptedIn ? "shortlisted" : "submitted"
            }`}
          >
            {passport.talentPoolOptedIn
              ? "Talent pool opted in"
              : passport.talentPoolConsentState === "withdrawn"
                ? "Consent withdrawn"
                : "Matching off"}
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 m-0">
          <div className="p-3 rounded-lg border border-[var(--line)] bg-[var(--surface)]">
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
              Email
            </dt>
            <dd className="m-0 mt-1 text-sm font-semibold break-all">
              {passport.email}{" "}
              <span className="text-xs font-normal text-muted">
                ({passport.emailVerified ? "verified" : "unverified"})
              </span>
            </dd>
          </div>
          <div className="p-3 rounded-lg border border-[var(--line)] bg-[var(--surface)]">
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
              Phone
            </dt>
            <dd className="m-0 mt-1 text-sm font-semibold">
              {passport.phone || "Not provided"}
            </dd>
          </div>
          <div className="p-3 rounded-lg border border-[var(--line)] bg-[var(--surface)]">
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
              Work setting
            </dt>
            <dd className="m-0 mt-1 text-sm font-semibold">
              {formatRoleLabel(passport.preferredWorkSetting)}
            </dd>
          </div>
          <div className="p-3 rounded-lg border border-[var(--line)] bg-[var(--surface)]">
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
              Availability
            </dt>
            <dd className="m-0 mt-1 text-sm font-semibold">
              {passport.availableHoursPerWeek != null
                ? `${passport.availableHoursPerWeek} hrs/wk`
                : "Unspecified"}
              {passport.timeZone ? ` · ${passport.timeZone}` : ""}
            </dd>
          </div>
        </dl>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-3 rounded-lg border border-[var(--line)] bg-[var(--surface)]">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted mb-1.5">
              Skills ({passport.skills.length})
            </div>
            <p className="m-0 text-sm">
              {passport.skills.length > 0
                ? passport.skills.join(", ")
                : "None listed"}
            </p>
          </div>
          <div className="p-3 rounded-lg border border-[var(--line)] bg-[var(--surface)]">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted mb-1.5">
              Languages ({passport.languages.length})
            </div>
            <p className="m-0 text-sm">
              {passport.languages.length > 0
                ? passport.languages.join(", ")
                : "None listed"}
            </p>
          </div>
          <div className="p-3 rounded-lg border border-[var(--line)] bg-[var(--surface)]">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted mb-1.5">
              Interested roles ({passport.interestedRoles.length})
            </div>
            <p className="m-0 text-sm">
              {passport.interestedRoles.length > 0
                ? passport.interestedRoles.join(", ")
                : "None selected"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg border border-[var(--line)] bg-[var(--surface)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText size={18} className="text-[var(--primary-ink)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <strong className="block text-sm truncate">
                {passport.resumeName || "No profile résumé uploaded"}
              </strong>
              <small className="text-muted text-xs">
                {passport.resumeName
                  ? "Latest résumé saved on the applicant's Careers profile"
                  : "Applicant has not saved a profile résumé yet"}
              </small>
            </div>
          </div>
          {passport.resumeName ? (
            <div className="flex flex-wrap gap-2">
              {isPdfResume ? (
                <a
                  href={`/api/admin/applicants/${encodeURIComponent(passport.applicantId)}/resume?preview=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button small secondary"
                >
                  Preview PDF <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              ) : null}
              <a
                href={`/api/admin/applicants/${encodeURIComponent(passport.applicantId)}/resume`}
                className="button small secondary"
              >
                <Download size={14} aria-hidden="true" /> Download
              </a>
            </div>
          ) : null}
        </div>
      </section>

      {/* 2. Earned & Locked Passport Titles */}
      <section
        className="panel grid gap-4"
        aria-labelledby="unified-titles-heading"
      >
        <div>
          <span className="eyebrow">02 · Passport Entitlements</span>
          <h2 id="unified-titles-heading" className="m-0">
            Earned &amp; locked headlines
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="grid gap-2 content-start">
            <div className="text-xs font-bold uppercase tracking-wide text-muted">
              Unlocked ({passport.earnedTitles.length})
            </div>
            {passport.earnedTitles.length > 0 ? (
              passport.earnedTitles.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-[var(--success-border)] bg-[var(--success-bg)] flex items-start gap-2.5"
                >
                  <CheckCircle2
                    size={16}
                    className="text-[var(--success)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <strong className="block text-sm">{item.title}</strong>
                    <small className="text-muted text-xs">{item.evidence}</small>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted m-0">
                No earned passport titles yet.
              </p>
            )}
          </div>

          <div className="grid gap-2 content-start">
            <div className="text-xs font-bold uppercase tracking-wide text-muted">
              Locked ({passport.lockedTitles.length})
            </div>
            {passport.lockedTitles.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg border border-dashed border-[var(--line-strong)] bg-[var(--surface)] flex items-start gap-2.5 opacity-85"
              >
                <Lock
                  size={15}
                  className="text-muted shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <strong className="block text-sm">{item.title}</strong>
                  <small className="text-muted text-xs">
                    {item.requirement}
                  </small>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Domain Expert Proofs & Verification Status */}
      <section
        className="panel grid gap-4"
        aria-labelledby="unified-proofs-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="eyebrow">03 · Proofs &amp; Verification</span>
            <h2 id="unified-proofs-heading" className="m-0">
              Domain proofs, voice checks &amp; linguist status
            </h2>
          </div>
          <Link
            href="/admin/specialists?view=proofs"
            className="text-link text-sm"
          >
            Review proofs workbench <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>

        {profile.domainProofs.length > 0 ? (
          <div className="grid gap-3">
            {profile.domainProofs.map((proof) => (
              <div
                key={proof.id}
                className="p-3.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] grid gap-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldCheck size={15} aria-hidden="true" />
                    <strong className="text-sm">
                      {CALIBRATION_EXAMS[proof.domain]?.shortTitle ?? proof.domain}
                    </strong>
                    <span className="text-sm text-muted">
                      — {proof.credentialTitle}
                    </span>
                  </div>
                  <span className={`status-badge ${proofStatusTone(proof.status)}`}>
                    {formatRoleLabel(proof.status)}
                  </span>
                </div>
                {proof.proofSummary ? (
                  <p className="m-0 text-sm text-muted">{proof.proofSummary}</p>
                ) : null}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                  <span>Updated {formatManilaDate(proof.updatedAt)}</span>
                  <span>
                    {proof.files.length} attached file
                    {proof.files.length === 1 ? "" : "s"}
                  </span>
                  {proof.reviewerNotes ? (
                    <span>Notes: {proof.reviewerNotes}</span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted m-0">
            No Medical or Legal domain proof submissions on file.
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[var(--line)]">
          <div className="p-3 rounded-lg border border-[var(--line)] bg-[var(--surface)]">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted mb-1">
              Voice &amp; identity verification
            </div>
            <p className="m-0 text-sm">
              {profile.verificationCases.length > 0
                ? profile.verificationCases
                    .map((c) => `${c.kind} (${c.state})`)
                    .join(" · ")
                : "No verification center cases started."}
            </p>
          </div>
          <div className="p-3 rounded-lg border border-[var(--line)] bg-[var(--surface)]">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted mb-1">
              Linguist directory summary
            </div>
            <p className="m-0 text-sm">
              {profile.linguistSummary.totalCards} language card
              {profile.linguistSummary.totalCards === 1 ? "" : "s"} ·{" "}
              {profile.linguistSummary.passedAttempts} passed evaluation
              {profile.linguistSummary.passedAttempts === 1 ? "" : "s"}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Applications History */}
      <section
        className="panel grid gap-4"
        aria-labelledby="unified-apps-heading"
      >
        <div>
          <span className="eyebrow">04 · Applications</span>
          <h2 id="unified-apps-heading" className="m-0">
            Application history ({profile.applications.length})
          </h2>
        </div>

        {profile.applications.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm min-w-[560px]">
              <thead>
                <tr className="border-b border-[var(--line)] text-xs uppercase tracking-wide text-muted">
                  <th className="py-2 pr-4 font-semibold">Role</th>
                  <th className="py-2 pr-4 font-semibold">Status</th>
                  <th className="py-2 pr-4 font-semibold">Submitted (Manila)</th>
                  <th className="py-2 font-semibold">Résumé</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {profile.applications.map((app) => (
                  <tr key={app.id}>
                    <td className="py-2.5 pr-4 font-semibold">{app.jobTitle}</td>
                    <td className="py-2.5 pr-4">
                      <span className={`status-badge ${app.status}`}>
                        {statusLabels[
                          app.status as (typeof applicationStatuses)[number]
                        ] ?? formatRoleLabel(app.status)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-muted">
                      {formatManilaDate(app.submittedAt)}
                    </td>
                    <td className="py-2.5">
                      {app.hasResume ? (
                        <a
                          href={`/api/admin/applications/${encodeURIComponent(app.id)}/resume`}
                          className="text-link text-xs"
                        >
                          {app.resumeName || "Download"}
                        </a>
                      ) : (
                        <span className="text-xs text-muted">None</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted m-0">
            No job applications submitted yet.
          </p>
        )}
      </section>

      {/* 5. Specialist Tiering & Calibration Review */}
      <section
        className="panel grid gap-4"
        aria-labelledby="unified-tiering-heading"
      >
        <div>
          <span className="eyebrow">05 · Calibration &amp; Tiering</span>
          <h2 id="unified-tiering-heading" className="m-0">
            Specialist review &amp; standing controls
          </h2>
        </div>

        {profile.specialistDetail ? (
          <SpecialistReviewPanel specialist={profile.specialistDetail} />
        ) : (
          <p className="text-sm text-muted m-0">
            This applicant has not started a domain calibration exam yet. Once
            they submit an assessment in{" "}
            <Link href="/calibration" className="text-link">
              /calibration
            </Link>
            , their tiering, IAA, NDA, and Pod-Ready controls appear here
            automatically.
          </p>
        )}
      </section>
    </div>
  );
}
