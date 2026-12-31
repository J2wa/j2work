import { requireAdmin } from "@/lib/admin";
import { directory, offers } from "@/lib/linguists/store";
import { Directory } from "@/components/linguists/directory";
export default async function Page() {
  const admin = await requireAdmin();
  const [data, exams] = await Promise.all([directory(admin.id), offers(true)]);
  return <Directory {...data} offers={exams} />;
}
