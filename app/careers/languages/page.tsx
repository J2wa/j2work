import Link from "next/link";
import { eq } from "drizzle-orm";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { parseStringListJson } from "@/lib/consent";
import { hasBasicSkillProfile, hasProfilePhoto } from "@/lib/assessment-gates";
import { mine, offers } from "@/lib/linguists/store";
import { ProfilePhotoUploader } from "@/components/profile-photo-uploader";
import { Languages } from "@/components/linguists/applicant";

export const metadata = {
  title: "Languages & linguistics",
  robots: { index: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id, name } = await requireApplicant(false);
  const [data, exams, params, account] = await Promise.all([
    mine(id),
    offers(),
    searchParams,
    db().query.user.findFirst({
      where: eq(user.id, id),
      columns: {
        name: true,
        image: true,
        timeZone: true,
        skillsJson: true,
        languagesJson: true,
      },
    }),
  ]);
  const photoReady = hasProfilePhoto(account?.image);
  const basicProfile = hasBasicSkillProfile({
    name: account?.name ?? name,
    timeZone: account?.timeZone ?? "",
    skills: account ? parseStringListJson(account.skillsJson) : [],
    languages: account ? parseStringListJson(account.languagesJson) : [],
  });

  return (
    <>
      {!photoReady ? (
        <ProfilePhotoUploader
          name={account?.name ?? name}
          initialHasPhoto={false}
          variant="gate"
          compact
          context="language assessments"
        />
      ) : null}
      {photoReady && !basicProfile.ok ? (
        <div
          className="panel mb-5 flex flex-wrap items-center justify-between gap-3"
          role="note"
        >
          <div>
            <strong>Complete your profile to start language assessments</strong>
            <p className="text-sm text-muted m-0">
              Add your {basicProfile.missing.join(", ")} on your profile first.
              You can still edit your language cards below.
            </p>
          </div>
          <Link href="/careers/profile#profile-details" className="button small secondary">
            Complete profile
          </Link>
        </div>
      ) : null}
      <Languages {...data} offers={exams} initial={params.tab || "profile"} />
    </>
  );
}
