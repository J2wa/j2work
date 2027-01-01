import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { Brand, Footer } from "@/components/brand";
import { AdminNav } from "@/components/admin-nav";
import { SessionRefresh } from "@/components/session-refresh";
import { ThemeToggle } from "@/components/theme-toggle";
import { pilot } from "@/lib/p5-local";
import { isRecruiterResolutionEnabled } from "@/lib/p3-flags";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Recruitment administration",
  robots: { index: false, follow: false },
};

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();
  return (
    <>
      <SessionRefresh />
      <header className="site-header">
        <div className="shell header-row">
          <Brand />
          <div className="header-actions-group">
            <ThemeToggle />
            <Link href="/careers" className="button small secondary">
              View careers <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>
      <div className="portal-subnav-bar">
        <div className="shell">
          <AdminNav
            talentEnabled={pilot()}
            recruiterResolutionEnabled={isRecruiterResolutionEnabled()}
          />
        </div>
      </div>
      <main id="main" className="shell portal-main">
        {children}
      </main>
      <Footer />
    </>
  );
}
