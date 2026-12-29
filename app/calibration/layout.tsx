import Link from "next/link";
import { Brand, Footer } from "@/components/brand";
import { PortalNav } from "@/components/portal-nav";
import { SessionRefresh } from "@/components/session-refresh";
import { requireApplicant } from "@/lib/auth";
import { pilot } from "@/lib/p5-local";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Specialist Calibration",
  robots: { index: false, follow: false },
};

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const applicant = await requireApplicant(false);
  return (
    <>
      <header className="site-header">
        <div className="shell header-row">
          <Brand />
          <div className="header-actions">
            {applicant.role === "admin" && (
              <Link href="/admin" className="text-link">
                Admin dashboard
              </Link>
            )}
            <Link href="/careers/profile" className="button small secondary">
              My profile
            </Link>
          </div>
        </div>
        <div className="scroll-progress" id="scrollProgress" aria-hidden="true" />
      </header>
      <div className="portal-subnav-bar">
        <SessionRefresh />
        <div className="shell">
          <PortalNav talentEnabled={pilot()} />
        </div>
      </div>
      <main id="main" className="shell portal-main">
        {children}
      </main>
      <Footer />
    </>
  );
}
