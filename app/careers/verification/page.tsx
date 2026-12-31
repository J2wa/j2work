import { matchesProject, requiredVariety } from "@/lib/verification/projects";
import { requireApplicant } from "@/lib/auth";
import { dashboard } from "@/lib/verification/server";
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
  const { job } = await searchParams;
  const data = await dashboard(u.id);
  if (typeof job !== "string" || !requiredVariety(job))
    return <Applicant data={data} />;
  // Keep unrelated cases and general language screening out of the project flow.
  return (
    <Applicant
      key={job}
      project={job}
      data={{
        ...data,
        templates: data.templates.filter((t) => matchesProject(t.spec, job)),
        cases: data.cases.filter((c) => matchesProject(c.spec, job)),
      }}
    />
  );
}
