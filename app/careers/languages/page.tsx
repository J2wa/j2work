import { requireApplicant } from "@/lib/auth";
import { mine, offers } from "@/lib/linguists/store";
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
  const { id } = await requireApplicant(false);
  const [data, exams, params] = await Promise.all([
    mine(id),
    offers(),
    searchParams,
  ]);
  return (
    <Languages {...data} offers={exams} initial={params.tab || "profile"} />
  );
}
