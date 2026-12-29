import { pilot } from "@/lib/p5-local";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { eq } from "drizzle-orm";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import { jobs, specialistProfiles } from "@/lib/db/schema";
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
import { user } from "@/lib/db/schema";

export const metadata = { title: "My profile" };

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
          <span className="eyebrow">Applicant Portal</span>
          <h1>My profile</h1>
          {pilot() && <Link href="/talent" className="text-link">My availability and private offers</Link>}
          <p>
            Keep your contact details, availability, job interests, and saved
            resume up to date for one-click applications.
          </p>
        </div>
        <Link href="/calibration" className="button secondary">
          {specialistProfile
            ? `Calibration: ${QUALITY_TIER_LABELS[specialistProfile.qualityTier]}`
            : "Take domain calibration"}{" "}
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      {specialistProfile && (
        <div className="panel calibration-profile-banner">
          <div>
            <span className="eyebrow">Specialist Calibration Status</span>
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
            Open calibration portal <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      )}
      <div className="panel mb-6"><h2>Expertise and recommendations</h2><p>Manage specialties, language proficiency, equipment, certificates and work samples.</p><Link className="text-link" href="/careers/expertise">Edit expertise and see matches →</Link></div>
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
    </>
  );
}
