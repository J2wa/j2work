import { requireAdmin } from "@/lib/admin";
import { dashboard } from "@/lib/verification/server";
import { Admin } from "@/components/verification/admin";
export const metadata = {
  title: "Verification center",
  robots: { index: false },
};
export default async function Page() {
  const u = await requireAdmin();
  return <Admin data={await dashboard(u.id, true)} />;
}
