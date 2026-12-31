import { requireApplicant } from "@/lib/auth";
import { dashboard } from "@/lib/verification/server";
import { Applicant } from "@/components/verification/applicant";
export const metadata = {
  title: "Verification center",
  robots: { index: false },
};
export default async function Page() {
  const u = await requireApplicant(false);
  return <Applicant data={await dashboard(u.id)} />;
}
