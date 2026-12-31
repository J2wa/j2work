import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { eq } from "drizzle-orm";
import { pilot } from "@/lib/p5-local";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import { jobs, specialistProfiles, user } from "@/lib/db/schema";
import {
  CALIBRATION_EXAMS,
  QUALITY_TIER_LABELS,
} from "@/lib/calibration-catalog";
import { parseInterestedRoles } from "@/lib/role-catalog";
import { ProfileForm } from "@/components/profile-form";
import {
  parseStringListJson,
  resolveConsentState,
} from "@/lib/consent";
import { isEmailVerificationEnabled } from "@/lib/p3-flags";

export const metadata = { title: "Profile" };

export default async function Page() {
  const applicant = await requireApplicant(false);
  const [freshApplicant, activeJobs, specialistProfile] = await Promise.all([
    db().query.user.findFirst({ where: eq(user.id, applicant.id) }),
    db().select({ title: jobs.title }).from(jobs).where(eq(jobs.isActive, true)),
    db().query.specialistProfiles.findFirst({
      where: eq(specialistProfiles.applicantId, applicant.id),
    }),
  ]);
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
  return (
    <>
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Applicant portal</span>
          <h1>Profile</h1>
          <p>
            Manage your contact details, expertise, résumé, assessments, and
            talent-pool preferences in one place.
          </p>
        </div>
        <Link href="/calibration" className="button secondary">
          {specialistProfile
            ? `Assessments: ${QUALITY_TIER_LABELS[specialistProfile.qualityTier]}`
            : "Open assessments"}{" "}
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>

      <nav className="profile-quick-links mb-6" aria-label="Profile sections">
        <a href="#profile-details" className="ac-chip">
          Details &amp; preferences
        </a>
        <Link href="/careers/expertise" className="ac-chip">
          Expertise &amp; skills
        </Link>
        <a href="#profile-resume" className="ac-chip">
          Résumé
        </a>
        <a href="#talent-pool-consent" className="ac-chip">
          Talent-pool matching
        </a>
        <Link href="/calibration" className="ac-chip">
          Assessments
        </Link>
        {pilot() ? (
          <Link href="/talent" className="ac-chip">
            Availability &amp; offers
          </Link>
        ) : null}
      </nav>

      <section className="panel mb-6">
        <h2>Languages &amp; linguistics</h2>
        <p className="text-muted mt-1">Add languages, request a review or practice a skill. Your existing profile and applications stay intact.</p>
        <a className="text-link mt-2" href="/careers/languages">Open language profile →</a>
        <div><a className="text-link mt-2" href="/careers/verification">Voice, identity and residency verification →</a></div>
      </section>
      {specialistProfile && (
        <div className="panel calibration-profile-banner">
          <div>
            <span className="eyebrow">Assessment status</span>
            <p className="mt-1">
              <strong>
                {QUALITY_TIER_LABELS[specialistProfile.qualityTier]}
              </strong>{" "}
              · {CALIBRATION_EXAMS[specialistProfile.primaryDomain].title}
              {specialistProfile.calibrationScore != null
                ? ` · Score ${specialistProfile.calibrationScore}/100`
                : ""}
              {specialistProfile.podReady ? " · Pod-Ready" : ""}
            </p>
          </div>
          <Link href="/calibration" className="text-link">
            Open assessments <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      )}
      <div className="panel mb-6">
        <h2>Expertise &amp; skills</h2>
        <p className="text-muted mt-1">
          Manage specialties, language proficiency, dialects, equipment,
          credentials, and work samples.
        </p>
        <Link className="text-link mt-2" href="/careers/expertise">
          Edit expertise &amp; see matches →
        </Link>
      </div>
      <div id="profile-details">
        <ProfileForm
          availableRoles={activeJobs.map((j) => j.title)}
          emailVerificationEnabled={isEmailVerificationEnabled()}
          profile={{
            id: record.id,
            name: record.name,
            email: record.email,
            emailVerified: freshApplicant?.emailVerified ?? false,
            phone: record.phone || "",
            preferredWorkSetting: record.preferredWorkSetting,
            referredBy: record.referredBy || "",
            talentPoolOptIn: record.talentPoolOptIn || false,
            consentState: consent.state,
            consentVersion: consent.privacyNoticeVersion,
            interestedRoles: parseInterestedRoles(record.interestedRoles),
            skills: freshApplicant
              ? parseStringListJson(freshApplicant.skillsJson)
              : [],
            languages: freshApplicant
              ? parseStringListJson(freshApplicant.languagesJson)
              : [],
            timeZone: freshApplicant?.timeZone || "",
            availableHoursPerWeek: freshApplicant?.availableHoursPerWeek ?? null,
            resumeName: record.resumeName,
          }}
        />
      </div>
    </>
  );
}
