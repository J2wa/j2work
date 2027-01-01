import { eq } from "drizzle-orm";
import { matchesProject, requiredVariety } from "@/lib/verification/projects";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { dashboard } from "@/lib/verification/server";
import { hasProfilePhoto } from "@/lib/assessment-gates";
import { ProfilePhotoUploader } from "@/components/profile-photo-uploader";
import { Applicant } from "@/components/verification/applicant";

export const metadata = {
  title: "Verification center",
  robots: { index: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ job?: string | string[] }>;
}) {
  const u = await requireApplicant(false);
  const [{ job }, data, account] = await Promise.all([
    searchParams,
    dashboard(u.id),
    db().query.user.findFirst({
      where: eq(user.id, u.id),
      columns: { name: true, image: true },
    }),
  ]);
  const photoReady = hasProfilePhoto(account?.image);
  const displayName = account?.name ?? u.name;

  const filteredData =
    typeof job !== "string" || !requiredVariety(job)
      ? data
      : {
          ...data,
          templates: data.templates.filter((t) => matchesProject(t.spec, job)),
          cases: data.cases.filter((c) => matchesProject(c.spec, job)),
        };

  if (!photoReady && filteredData.cases.length === 0) {
    return (
      <div className="grid gap-4">
        <div className="portal-welcome">
          <div>
            <span className="eyebrow">Applicant portal</span>
            <h1>Verification center</h1>
            <p>
              Upload your profile photo first to unlock speech, education,
              identity, and residency verification.
            </p>
          </div>
        </div>
        <ProfilePhotoUploader
          name={displayName}
          initialHasPhoto={false}
          variant="gate"
          context="Verification Center"
        />
      </div>
    );
  }

  return (
    <>
      {!photoReady ? (
        <ProfilePhotoUploader
          name={displayName}
          initialHasPhoto={false}
          variant="gate"
          compact
          context="new verification submissions"
        />
      ) : null}
      {typeof job !== "string" || !requiredVariety(job) ? (
        <Applicant data={filteredData} />
      ) : (
        // Keep unrelated cases and general language screening out of the project flow.
        <Applicant key={job} project={job} data={filteredData} />
      )}
    </>
  );
}
