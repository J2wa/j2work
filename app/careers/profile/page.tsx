import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  FileText,
  Languages,
  Layers,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { and, eq } from "drizzle-orm";
import { pilot } from "@/lib/p5-local";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  calibrationAttempts,
  jobs,
  specialistProfiles,
  user,
} from "@/lib/db/schema";
import {
  CALIBRATION_EXAMS,
  QUALITY_TIER_LABELS,
  SHIFT_LABELS,
} from "@/lib/calibration-catalog";
import { parseInterestedRoles } from "@/lib/role-catalog";
import { ProfileForm } from "@/components/profile-form";
import { ProfileBadgesShowcase } from "@/components/profile-badges-showcase";
import { VerificationBadge } from "@/components/verification-badge";
import {
  parseStringListJson,
  resolveConsentState,
} from "@/lib/consent";
import { isEmailVerificationEnabled } from "@/lib/p3-flags";
import { formatRoleLabel } from "@/lib/role-display";
import {
  BADGE_TIERS,
  computeProfileReadiness,
  resolveApplicantBadges,
} from "@/lib/verification-badges";
import styles from "./profile.module.css";

export const metadata = { title: "Profile" };

function initialsFor(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "AC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default async function Page() {
  const applicant = await requireApplicant(false);
  const emailVerificationEnabled = isEmailVerificationEnabled();

  const [freshApplicant, activeJobs, specialistProfile, passedAttempts] =
    await Promise.all([
      db().query.user.findFirst({ where: eq(user.id, applicant.id) }),
      db()
        .select({ title: jobs.title })
        .from(jobs)
        .where(eq(jobs.isActive, true)),
      db().query.specialistProfiles.findFirst({
        where: eq(specialistProfiles.applicantId, applicant.id),
      }),
      db()
        .selectDistinct({ domain: calibrationAttempts.domain })
        .from(calibrationAttempts)
        .where(
          and(
            eq(calibrationAttempts.applicantId, applicant.id),
            eq(calibrationAttempts.status, "passed"),
          ),
        ),
    ]);

  // Optional tables queried defensively so minimal test schemas render cleanly.
  let hasTalentCard = false;
  let talentCardVerified = false;
  let expertisePaths: string[] = [];
  let approvedVoiceVerification = false;
  let passedLinguistAssessment = false;

  try {
    const tcRes = await db().$client.execute({
      sql: "SELECT revision, verified_at, details FROM talent_cards WHERE applicant=? LIMIT 1",
      args: [applicant.id],
    });
    const row = tcRes.rows[0];
    if (row) {
      hasTalentCard = Boolean(row.revision);
      talentCardVerified = Boolean(row.verified_at);
      try {
        const parsed = JSON.parse(String(row.details)) as { paths?: unknown };
        if (Array.isArray(parsed?.paths)) {
          expertisePaths = parsed.paths.filter(
            (p): p is string => typeof p === "string",
          );
        }
      } catch {
        expertisePaths = [];
      }
    }
  } catch {
    // talent_cards table unavailable in minimal DB setups
  }

  try {
    const vcRes = await db().$client.execute({
      sql: "SELECT 1 FROM verification_cases WHERE owner=? AND state='Approved' LIMIT 1",
      args: [applicant.id],
    });
    approvedVoiceVerification = vcRes.rows.length > 0;
  } catch {
    // verification_cases table unavailable in minimal DB setups
  }

  try {
    const lgRes = await db().$client.execute({
      sql: "SELECT 1 FROM linguist_attempts a JOIN linguist_cards c ON c.id=a.card WHERE c.owner=? AND a.state='Passed' LIMIT 1",
      args: [applicant.id],
    });
    passedLinguistAssessment = lgRes.rows.length > 0;
  } catch {
    // linguist tables unavailable in minimal DB setups
  }

  const record = freshApplicant ?? applicant;
  const consent = freshApplicant
    ? resolveConsentState(freshApplicant)
    : {
        state: "not_opted_in" as const,
        current: false,
        privacyNoticeVersion: null,
        decidedAt: null,
        withdrawnAt: null,
      };
  const skills = freshApplicant
    ? parseStringListJson(freshApplicant.skillsJson)
    : [];
  const languages = freshApplicant
    ? parseStringListJson(freshApplicant.languagesJson)
    : [];
  const interestedRoles = parseInterestedRoles(record.interestedRoles);
  const timeZone = freshApplicant?.timeZone || "";
  const availableHoursPerWeek = freshApplicant?.availableHoursPerWeek ?? null;
  const emailVerified = freshApplicant?.emailVerified ?? false;
  const talentPoolOptedIn = Boolean(
    record.talentPoolOptIn && consent.state === "opted_in",
  );
  const passedCalibrationDomains = passedAttempts.map((a) => a.domain);
  const qualityTier = specialistProfile?.qualityTier ?? "applicant";

  const badgeState = resolveApplicantBadges({
    specialistProfile: specialistProfile
      ? {
          primaryDomain: specialistProfile.primaryDomain,
          qualityTier: specialistProfile.qualityTier,
          calibrationScore: specialistProfile.calibrationScore,
          iaaScore: specialistProfile.iaaScore,
          credentialVerified: specialistProfile.credentialVerified,
          ndaSigned: specialistProfile.ndaSigned,
          podReady: specialistProfile.podReady,
        }
      : null,
    passedCalibrationDomains,
    skills,
    languages,
    interestedRoles,
    expertisePaths,
    talentCardVerified,
    approvedVoiceVerification,
    passedLinguistAssessment,
  });

  const readiness = computeProfileReadiness({
    name: record.name,
    timeZone,
    availableHoursPerWeek,
    emailVerificationEnabled,
    emailVerified,
    resumeName: record.resumeName ?? null,
    skills,
    languages,
    hasTalentCard,
    passedCalibrationCount: passedCalibrationDomains.length,
    qualityTier: specialistProfile?.qualityTier ?? null,
    talentPoolOptedIn,
  });

  const primaryBadge = badgeState.primaryBadge;
  const primaryBadgeMeta = BADGE_TIERS[primaryBadge.tier];
  const clearanceParts: string[] = [];
  if (specialistProfile?.credentialVerified) clearanceParts.push("Cred ✓");
  if (specialistProfile?.ndaSigned) clearanceParts.push("NDA ✓");
  if (approvedVoiceVerification) clearanceParts.push("Voice ✓");

  return (
    <div className={styles.pageStack}>
      {/* Identity & Verification Hero */}
      <section className={styles.hero} aria-labelledby="profile-hero-heading">
        <div className={styles.heroTop}>
          <div className={styles.heroIdentity}>
            <span className={styles.heroEyebrow}>
              <Sparkles size={13} aria-hidden="true" />
              ACES Careers · Applicant Profile
            </span>

            <div className={styles.heroIdentityRow}>
              <div className={styles.avatar} aria-hidden="true">
                {initialsFor(record.name)}
              </div>
              <div className={styles.heroIdentityText}>
                <h1 id="profile-hero-heading">{record.name}</h1>
                <div className={styles.heroMeta}>
                  <span>{record.email}</span>
                  {emailVerificationEnabled ? (
                    emailVerified ? (
                      <span className={styles.heroVerifiedPill}>
                        <CheckCircle2 size={12} aria-hidden="true" />
                        Email verified
                      </span>
                    ) : (
                      <span className={styles.heroPendingPill}>
                        Email unverified
                      </span>
                    )
                  ) : null}
                  <span>{formatRoleLabel(record.preferredWorkSetting)}</span>
                  {timeZone ? <span>{timeZone}</span> : null}
                </div>
              </div>
            </div>

            <div className={styles.readinessBarWrap}>
              <div className={styles.readinessLabelRow}>
                <span>
                  Profile readiness:{" "}
                  <strong>
                    {readiness.percent}% ({readiness.completedCount}/
                    {readiness.totalCount})
                  </strong>
                </span>
                {readiness.nextStep ? (
                  <span>Next: {readiness.nextStep.label}</span>
                ) : (
                  <span>All checklist steps complete</span>
                )}
              </div>
              <div
                className={styles.readinessTrack}
                role="progressbar"
                aria-valuenow={readiness.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Profile readiness progress"
              >
                <div
                  className={styles.readinessFill}
                  style={{ width: `${readiness.percent}%` }}
                />
              </div>
            </div>

            <div className={styles.heroActions}>
              <Link href="/calibration" className={styles.heroBtnPrimary}>
                <Award size={15} aria-hidden="true" />
                {specialistProfile
                  ? `Assessments: ${QUALITY_TIER_LABELS[specialistProfile.qualityTier]}`
                  : "Start domain calibration"}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <a href="#verification-badges" className={styles.heroBtnGhost}>
                View badges ({badgeState.earned.length})
              </a>
            </div>
          </div>

          <div className={styles.heroBadgeStage}>
            <VerificationBadge
              kind={primaryBadge.kind}
              id={primaryBadge.id}
              tier={primaryBadge.tier}
              variant="hero"
              size={148}
            />
            <span className={styles.heroBadgeCaption}>
              {primaryBadge.earned
                ? `${primaryBadge.name} · ${primaryBadgeMeta.shortLabel}`
                : `Next unlock: ${primaryBadge.name}`}
            </span>
          </div>
        </div>

        <div className={styles.telemetryGrid} aria-label="Profile standing">
          <div className={styles.telemetryCell}>
            <span>Quality tier</span>
            <strong>{QUALITY_TIER_LABELS[qualityTier]}</strong>
            <small>
              {specialistProfile
                ? CALIBRATION_EXAMS[specialistProfile.primaryDomain].shortTitle
                : "Pass ≥ 80 to earn Calibrated"}
            </small>
          </div>
          <div className={styles.telemetryCell}>
            <span>Calibration score</span>
            <strong>
              {specialistProfile?.calibrationScore != null
                ? `${specialistProfile.calibrationScore}/100`
                : "Not taken"}
            </strong>
            <small>
              {passedCalibrationDomains.length}{" "}
              {passedCalibrationDomains.length === 1 ? "domain" : "domains"}{" "}
              passed
            </small>
          </div>
          <div className={styles.telemetryCell}>
            <span>Clearance</span>
            <strong>
              {clearanceParts.length > 0 ? clearanceParts.join(" · ") : "Pending"}
            </strong>
            <small>
              {specialistProfile?.podReady
                ? "Pod-Ready for client pods"
                : specialistProfile
                  ? SHIFT_LABELS[specialistProfile.shiftAvailability]
                  : "Verification & NDA status"}
            </small>
          </div>
          <div className={styles.telemetryCell}>
            <span>Pool &amp; résumé</span>
            <strong>
              {talentPoolOptedIn ? "Opted in" : "Matching off"}
            </strong>
            <small>
              {record.resumeName ? "Résumé on file" : "No résumé uploaded"}
            </small>
          </div>
        </div>
      </section>

      {/* Quick Section Navigation */}
      <nav className={styles.quickNav} aria-label="Profile sections">
        <a href="#verification-badges" className={styles.quickLink}>
          <Award size={14} aria-hidden="true" />
          Badges
        </a>
        <a href="#profile-hubs" className={styles.quickLink}>
          <Layers size={14} aria-hidden="true" />
          Verification hubs
        </a>
        <a href="#profile-details" className={styles.quickLink}>
          <UserRound size={14} aria-hidden="true" />
          Details &amp; preferences
        </a>
        <a href="#profile-resume" className={styles.quickLink}>
          <FileText size={14} aria-hidden="true" />
          Résumé
        </a>
        <a href="#talent-pool-consent" className={styles.quickLink}>
          <ShieldCheck size={14} aria-hidden="true" />
          Talent-pool matching
        </a>
        <Link href="/calibration" className={styles.quickLink}>
          <Sparkles size={14} aria-hidden="true" />
          Assessments
        </Link>
        {pilot() ? (
          <Link href="/talent" className={styles.quickLink}>
            <Clock size={14} aria-hidden="true" />
            Availability &amp; offers
          </Link>
        ) : null}
      </nav>

      {/* Verification Badges Showcase */}
      <ProfileBadgesShowcase
        badges={badgeState.all}
        earnedCount={badgeState.earned.length}
        qualityTier={qualityTier}
        primaryDomain={specialistProfile?.primaryDomain ?? null}
      />

      {/* 3-Card Portal Hubs Bento */}
      <section id="profile-hubs" aria-label="Verification and specialty hubs">
        <div className={styles.hubsGrid}>
          <Link href="/careers/expertise" className={styles.hubCard}>
            <div className={styles.hubTop}>
              <span className={styles.hubIcon} aria-hidden="true">
                <Layers size={20} />
              </span>
              <span
                className={
                  hasTalentCard ? styles.hubStatusDone : styles.hubStatus
                }
              >
                {talentCardVerified
                  ? "Verified"
                  : hasTalentCard
                    ? "Saved"
                    : "Action needed"}
              </span>
            </div>
            <h2>Expertise &amp; skills</h2>
            <p>
              Manage specialties, professional credentials, equipment, work
              samples, and view matched openings.
            </p>
            <span className={styles.hubLinkLabel}>
              Edit expertise &amp; matches{" "}
              <ArrowRight size={14} aria-hidden="true" />
            </span>
          </Link>

          {/* Plain <a> required so route-specific microphone Permissions-Policy applies. */}
          <a href="/careers/languages" className={styles.hubCard}>
            <div className={styles.hubTop}>
              <span className={styles.hubIcon} aria-hidden="true">
                <Languages size={20} />
              </span>
              <span
                className={
                  passedLinguistAssessment
                    ? styles.hubStatusDone
                    : styles.hubStatus
                }
              >
                {passedLinguistAssessment
                  ? "Assessment passed"
                  : `${languages.length} listed`}
              </span>
            </div>
            <h2>Languages &amp; linguistics</h2>
            <p>
              Add language pairs, practice calibration tasks, and complete
              bilingual or SEA proficiency reviews.
            </p>
            <span className={styles.hubLinkLabel}>
              Open language profile <ArrowRight size={14} aria-hidden="true" />
            </span>
          </a>

          {/* Plain <a> required so route-specific microphone Permissions-Policy applies. */}
          <a href="/careers/verification" className={styles.hubCard}>
            <div className={styles.hubTop}>
              <span className={styles.hubIcon} aria-hidden="true">
                <ShieldCheck size={20} />
              </span>
              <span
                className={
                  approvedVoiceVerification
                    ? styles.hubStatusDone
                    : styles.hubStatus
                }
              >
                {approvedVoiceVerification ? "Approved" : "Open center"}
              </span>
            </div>
            <h2>Voice, identity &amp; residency</h2>
            <p>
              Submit speech samples, education records, and identity/residency
              checks required for specialist projects.
            </p>
            <span className={styles.hubLinkLabel}>
              Open verification center{" "}
              <ArrowRight size={14} aria-hidden="true" />
            </span>
          </a>
        </div>
      </section>

      {/* Main Profile Form & Sticky Sidebar */}
      <div id="profile-details">
        <ProfileForm
          availableRoles={activeJobs.map((j) => j.title)}
          emailVerificationEnabled={emailVerificationEnabled}
          readiness={readiness}
          profile={{
            id: record.id,
            name: record.name,
            email: record.email,
            emailVerified,
            phone: record.phone || "",
            preferredWorkSetting: record.preferredWorkSetting,
            referredBy: record.referredBy || "",
            talentPoolOptIn: record.talentPoolOptIn || false,
            consentState: consent.state,
            consentVersion: consent.privacyNoticeVersion,
            interestedRoles,
            skills,
            languages,
            timeZone,
            availableHoursPerWeek,
            resumeName: record.resumeName,
          }}
        />
      </div>
    </div>
  );
}
