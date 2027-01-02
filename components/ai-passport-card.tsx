"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import type { ApplicantPassport } from "@/lib/passport";
import { VerificationBadge } from "./verification-badge";
import styles from "./ai-passport-card.module.css";

const ACES_MARK_PATH =
  "M342 783L797 327V706H863V452H940V783H720V517L528 706H672V783Z";

function AcesPassportMark({
  dotColor = "#38bdf8",
  width = 34,
}: {
  dotColor?: string;
  width?: number;
}) {
  return (
    <svg
      viewBox="320 305 640 500"
      width={width}
      height={Math.round((width * 500) / 640)}
      aria-hidden="true"
      style={{ display: "block", width: `${width}px`, height: "auto" }}
    >
      <path d={ACES_MARK_PATH} fill="currentColor" />
      <rect x="863" y="327" width="77" height="78" fill={dotColor} />
    </svg>
  );
}

function PassportAvatar({
  passport,
  showPhoto,
  className,
}: {
  passport: ApplicantPassport;
  showPhoto: boolean;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  if (showPhoto && passport.hasPhoto && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/admin/applicants/${passport.applicantId}/photo`}
        alt={`Profile photo for ${passport.fullName}`}
        className={className}
        onError={() => setBroken(true)}
      />
    );
  }
  return <span aria-hidden="true">{passport.avatarInitials}</span>;
}

export function AiPassportCard({
  passport,
  variant = "row",
  showPhoto = true,
  href,
}: {
  passport: ApplicantPassport;
  variant?: "row" | "booklet";
  showPhoto?: boolean;
  href?: string;
}) {
  const [view, setView] = useState<"open" | "cover">("open");
  const [finish, setFinish] = useState<"ceramic" | "obsidian">("ceramic");
  const [initialsOnly, setInitialsOnly] = useState(false);

  if (variant === "row") {
    const profileHref =
      href ?? `/admin/talent-bench/${encodeURIComponent(passport.applicantId)}`;
    return (
      <article className={styles.rowCard}>
        <div className={styles.rowAvatar}>
          <PassportAvatar passport={passport} showPhoto={showPhoto} />
        </div>

        <div className={styles.rowMain}>
          <div className={styles.rowTop}>
            <h2 className={styles.rowName}>
              <Link href={profileHref}>{passport.fullName}</Link>
            </h2>
            <span className={styles.passportIdChip}>
              {passport.passportNumber}
            </span>
            <span
              className={`${styles.pill} ${
                passport.standing === "senior_adjudicator"
                  ? styles.pillGold
                  : passport.standing === "verified_specialist" ||
                      passport.standing === "calibrated"
                    ? styles.pillEmerald
                    : ""
              }`}
            >
              {passport.standingLabel}
            </span>
          </div>

          <div className={styles.rowSubline}>
            <span className={styles.rowTitle}>{passport.headlineTitle}</span>
            <span>{passport.email}</span>
            {passport.timeZone ? <span>{passport.timeZone}</span> : null}
          </div>

          <div className={styles.rowPills}>
            {passport.passportReady ? (
              <span className={`${styles.pill} ${styles.pillEmerald}`}>
                <CheckCircle2 size={12} aria-hidden="true" />
                Passport Ready
              </span>
            ) : null}
            {passport.podReady ? (
              <span className={`${styles.pill} ${styles.pillCobalt}`}>
                <ShieldCheck size={12} aria-hidden="true" />
                Pod-Ready
              </span>
            ) : null}
            {passport.pendingProofCount > 0 ? (
              <span className={`${styles.pill} ${styles.pillAmber}`}>
                {passport.pendingProofCount} Pending Proof
                {passport.pendingProofCount === 1 ? "" : "s"}
              </span>
            ) : null}
            {passport.talentPoolOptedIn ? (
              <span className={`${styles.pill} ${styles.pillCobalt}`}>
                Pool Opted In
              </span>
            ) : null}
            {passport.stamps.slice(0, 3).map((stamp) => (
              <span key={stamp.id} className={styles.pill}>
                {stamp.top} · {stamp.mid}
              </span>
            ))}
          </div>
        </div>

        <div className={styles.rowSide}>
          <div className={styles.rowStats}>
            <span>
              Readiness <strong>{passport.readiness.percent}%</strong>
            </span>
            <span>
              Apps <strong>{passport.applicationCount}</strong>
            </span>
          </div>
          <Link href={profileHref} className="button small secondary">
            Unified profile <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </article>
    );
  }

  const displayName = initialsOnly ? passport.initialsName : passport.fullName;
  const activeMrz = initialsOnly ? passport.mrzInitials : passport.mrz;
  const earnedBadges = passport.badges.earned.slice(0, 6);

  return (
    <section
      className={`${styles.bookletWrap} ${
        finish === "obsidian" ? styles.finishObsidian : styles.finishCeramic
      }`}
      aria-label="AI Verification Passport booklet"
    >
      <div className={styles.bookletToolbar}>
        <div className={styles.toolbarGroup}>
          <div className={styles.segmented} role="group" aria-label="Passport view">
            <button
              type="button"
              className={`${styles.segBtn} ${view === "open" ? styles.segBtnActive : ""}`}
              aria-pressed={view === "open"}
              onClick={() => setView("open")}
            >
              Open Passport
            </button>
            <button
              type="button"
              className={`${styles.segBtn} ${view === "cover" ? styles.segBtnActive : ""}`}
              aria-pressed={view === "cover"}
              onClick={() => setView("cover")}
            >
              Closed Cover
            </button>
          </div>

          <div className={styles.segmented} role="group" aria-label="Passport finish">
            <button
              type="button"
              className={`${styles.segBtn} ${finish === "ceramic" ? styles.segBtnActive : ""}`}
              aria-pressed={finish === "ceramic"}
              onClick={() => setFinish("ceramic")}
            >
              Archival Ceramic
            </button>
            <button
              type="button"
              className={`${styles.segBtn} ${finish === "obsidian" ? styles.segBtnActive : ""}`}
              aria-pressed={finish === "obsidian"}
              onClick={() => setFinish("obsidian")}
            >
              Obsidian Navy
            </button>
          </div>
        </div>

        <button
          type="button"
          className="button small secondary"
          aria-pressed={initialsOnly}
          onClick={() => setInitialsOnly((prev) => !prev)}
        >
          {initialsOnly ? "Name: Initials (Client-Blind)" : "Name: Full"}
        </button>
      </div>

      {view === "open" ? (
        <div className={styles.bookletShell}>
          <div className={styles.spread}>
            {/* PAGE 01: IDENTITY */}
            <article className={`${styles.page} ${styles.pageLeft}`}>
              <header className={styles.pageHead}>
                <div className={styles.pageBrand}>
                  <div className={styles.pageLogo}>
                    <AcesPassportMark width={34} />
                  </div>
                  <div>
                    <div className={styles.pageTitle}>
                      AI Verification Passport
                    </div>
                    <div className={`${styles.pageMeta} ${styles.pageMuted}`}>
                      Page 01 · Identity
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`${styles.pageMeta} ${styles.pageMuted}`}>
                    Type · Passport No.
                  </div>
                  <div className={`${styles.pageMeta} ${styles.pageAccent} font-bold`}>
                    P/AI · {passport.passportNumber}
                  </div>
                </div>
              </header>

              <div className={styles.bioRow}>
                <div className={styles.portraitCol}>
                  <div className={styles.portraitFrame}>
                    <PassportAvatar passport={passport} showPhoto={showPhoto} />
                    {passport.hasPhoto ? (
                      <span className={styles.portraitBadge}>ID</span>
                    ) : null}
                  </div>
                  <span className={`${styles.pageMeta} ${styles.pageMuted}`}>
                    {passport.hasPhoto ? "AES-256 Vault" : "Photo pending"}
                  </span>
                </div>

                <dl className={styles.fieldsGrid}>
                  <div className={`${styles.fieldBox} ${styles.fieldFull}`}>
                    <dt className={styles.pageMuted}>Holder Name</dt>
                    <dd>{displayName}</dd>
                  </div>

                  <div
                    className={`${styles.fieldBox} ${styles.fieldHighlight} ${styles.fieldFull}`}
                  >
                    <dt className={styles.pageMuted}>
                      <span>Verified Title</span>
                      <span className={styles.pageAccent}>
                        <Lock
                          size={10}
                          aria-hidden="true"
                          style={{ display: "inline", marginRight: 3 }}
                        />
                        {passport.earnedTitles.length > 0 ? "Earned" : "Pending"}
                      </span>
                    </dt>
                    <dd className={styles.pageAccent}>
                      {passport.headlineTitle}
                    </dd>
                  </div>

                  <div className={styles.fieldBox}>
                    <dt className={styles.pageMuted}>Standing Tier</dt>
                    <dd>{passport.standingLabel}</dd>
                  </div>

                  <div className={styles.fieldBox}>
                    <dt className={styles.pageMuted}>Time Zone</dt>
                    <dd>{passport.timeZone || "Unspecified"}</dd>
                  </div>

                  <div className={`${styles.fieldBox} ${styles.fieldFull}`}>
                    <dt className={styles.pageMuted}>Credential Attestation</dt>
                    <dd>{passport.attestationSummary}</dd>
                  </div>

                  <div className={styles.fieldBox}>
                    <dt className={styles.pageMuted}>Date of Issue</dt>
                    <dd>{passport.issuedDateLabel}</dd>
                  </div>

                  <div className={styles.fieldBox}>
                    <dt className={styles.pageMuted}>Status</dt>
                    <dd>
                      {passport.passportReady ? "ACTIVE" : "PENDING"}
                      {passport.ndaSigned ? " · NDA" : ""}
                    </dd>
                  </div>
                </dl>
              </div>

              <div
                className={styles.mrzStrip}
                aria-label="Machine readable passport zone"
              >
                <div>{activeMrz.line1}</div>
                <div>{activeMrz.line2}</div>
              </div>
            </article>

            {/* PAGE 02: STAMPS & BADGES */}
            <article className={`${styles.page} ${styles.pageRight}`}>
              <header className={styles.pageHead}>
                <div>
                  <div className={styles.pageTitle}>
                    Verification Stamps &amp; Record
                  </div>
                  <div className={`${styles.pageMeta} ${styles.pageMuted}`}>
                    Page 02 · NDA-Safe Summary
                  </div>
                </div>
                <span className={`${styles.pageMeta} ${styles.pageAccent} font-bold`}>
                  {passport.earnedTitles.length} Earned ·{" "}
                  {passport.lockedTitles.length} Locked
                </span>
              </header>

              {passport.stamps.length > 0 ? (
                <div className={styles.stampsGrid} aria-label="Verification stamps">
                  {passport.stamps.map((stamp) => (
                    <div
                      key={stamp.id}
                      className={`${styles.stamp} ${
                        stamp.tone === "emerald"
                          ? styles.stampEmerald
                          : stamp.tone === "gold"
                            ? styles.stampGold
                            : styles.stampCobalt
                      }`}
                    >
                      <span>{stamp.top}</span>
                      <strong>{stamp.mid}</strong>
                      <span>{stamp.bot}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className={`${styles.emptyStamps} ${styles.pageMuted}`}>
                  No verification stamps yet. Stamps unlock after approved domain
                  proofs, calibration exams (≥ 80%), or voice/linguist reviews.
                </div>
              )}

              <div>
                <div
                  className={`${styles.pageMeta} ${styles.pageMuted}`}
                  style={{ marginBottom: 8 }}
                >
                  Earned Verification Badges ({passport.badges.earned.length})
                </div>
                {earnedBadges.length > 0 ? (
                  <div className={styles.badgeStrip}>
                    {earnedBadges.map((badge) => (
                      <VerificationBadge
                        key={`${badge.kind}-${badge.id}`}
                        variant="token"
                        kind={badge.kind}
                        id={badge.id}
                        tier={badge.tier}
                        size={42}
                      />
                    ))}
                  </div>
                ) : (
                  <p className={styles.pageMuted} style={{ fontSize: 12.5, margin: 0 }}>
                    No live badges unlocked yet. Self-declared profile tags never
                    appear as verified passport credentials.
                  </p>
                )}
              </div>

              <div className={styles.fieldsGrid} style={{ flex: "none" }}>
                <div className={styles.fieldBox}>
                  <dt className={styles.pageMuted}>Calibration Score</dt>
                  <dd>
                    {passport.calibrationScore != null
                      ? `${passport.calibrationScore}/100`
                      : "Not taken"}
                  </dd>
                </div>
                <div className={styles.fieldBox}>
                  <dt className={styles.pageMuted}>IAA / Pod Status</dt>
                  <dd>
                    {passport.iaaScore != null ? `${passport.iaaScore}%` : "—"} ·{" "}
                    {passport.podReady ? "Pod-Ready" : "Not Pod-Ready"}
                  </dd>
                </div>
              </div>

              <footer className={`${styles.pageFoot} ${styles.pageMuted}`}>
                <span>No raw license IDs or client names disclosed.</span>
                <span className={styles.pageMeta}>
                  {passport.passportReady ? "VERIFIED RECORD" : "DRAFT RECORD"}
                </span>
              </footer>
            </article>
          </div>
        </div>
      ) : (
        <div className={styles.coverWrap}>
          <button
            type="button"
            className={styles.cover}
            onClick={() => setView("open")}
            aria-label="Open AI Verification Passport"
          >
            <div className={styles.coverSpine} aria-hidden="true" />
            <div className={styles.coverStitch} aria-hidden="true" />

            <div className={styles.pageMeta} style={{ letterSpacing: "0.18em" }}>
              Verified Expert Registry
            </div>

            <div className="flex flex-col items-center gap-4">
              <div className={styles.coverSeal}>
                <svg
                  className="absolute inset-0 w-full h-full opacity-80"
                  viewBox="0 0 180 180"
                  aria-hidden="true"
                >
                  <circle
                    cx="90"
                    cy="90"
                    r="82"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r="74"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.7"
                    strokeDasharray="3 4"
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r="64"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1"
                  />
                  <ellipse
                    cx="90"
                    cy="90"
                    rx="64"
                    ry="26"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.7"
                    opacity="0.55"
                  />
                  <ellipse
                    cx="90"
                    cy="90"
                    rx="26"
                    ry="64"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.7"
                    opacity="0.55"
                  />
                </svg>
                <div style={{ position: "relative", zIndex: 1, color: "#f8fafc" }}>
                  <AcesPassportMark dotColor="#e5be6a" width={68} />
                </div>
              </div>

              <div>
                <h2 className={styles.coverTitle}>AI Verification Passport</h2>
                <p
                  className={styles.pageMeta}
                  style={{ margin: "6px 0 0", opacity: 0.9 }}
                >
                  {passport.passportNumber}
                </p>
              </div>
            </div>

            <div className="w-full grid gap-3">
              <div className={styles.coverPlate}>
                <strong>{displayName}</strong>
                <span>{passport.headlineTitle}</span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <svg
                  viewBox="0 0 44 26"
                  width="40"
                  height="24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <rect x="2" y="2" width="40" height="22" rx="3" />
                  <line x1="2" y1="13" x2="15" y2="13" />
                  <line x1="29" y1="13" x2="42" y2="13" />
                  <circle cx="22" cy="13" r="6.5" />
                </svg>
                <span className={styles.pageMeta}>Click cover to open →</span>
              </div>
            </div>
          </button>
        </div>
      )}
    </section>
  );
}
