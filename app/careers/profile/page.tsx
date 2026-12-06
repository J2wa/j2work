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

export const metadata = { title: "My profile" };

export default async function Page() {
  const applicant = await requireApplicant();
  const [activeJobs, specialistProfile] = await Promise.all([
    db().select({ title: jobs.title }).from(jobs).where(eq(jobs.isActive, true)),
    db().query.specialistProfiles.findFirst({
      where: eq(specialistProfiles.applicantId, applicant.id),
    }),
  ]);
  return (
    <>
      <div className="portal-welcome">
        <div>
          <span className="eyebrow">Applicant Portal</span>
          <h1>My profile</h1>
          <p>
            Keep your contact details, job interests, and saved resume up to
            date for one-click applications.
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
      <ProfileForm
        availableRoles={activeJobs.map((j) => j.title)}
        profile={{
          id: applicant.id,
          name: applicant.name,
          email: applicant.email,
          phone: applicant.phone || "",
          preferredWorkSetting: applicant.preferredWorkSetting,
          referredBy: applicant.referredBy || "",
          talentPoolOptIn: applicant.talentPoolOptIn || false,
          interestedRoles: parseInterestedRoles(applicant.interestedRoles),
          resumeName: applicant.resumeName,
        }}
      />
    </>
  );
}
