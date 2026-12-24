import { OpenRoles } from "@/components/open-roles";
import { SetupNotice } from "@/components/setup-notice";

export const metadata = {
  title: "Open roles",
  description:
    "Browse current ACES Intelligence openings in data annotation, model evaluation, quality assurance, and engineering.",
  alternates: { canonical: "/careers" },
};

export default async function Page() {
  if (!process.env.TURSO_DATABASE_URL) return <SetupNotice />;
  return <OpenRoles />;
}
