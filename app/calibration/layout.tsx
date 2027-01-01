import { Brand, Footer } from "@/components/brand";
import { PortalNav } from "@/components/portal-nav";
import { SessionRefresh } from "@/components/session-refresh";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireApplicant } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Assessments",
  robots: { index: false, follow: false },
};

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireApplicant(false);
  return (
    <>
      <header className="site-header">
        <div className="shell header-row">
          <Brand />
          <ThemeToggle />
        </div>
        <div className="scroll-progress" id="scrollProgress" aria-hidden="true" />
      </header>
      <div className="portal-subnav-bar">
        <SessionRefresh />
        <div className="shell">
          <PortalNav />
        </div>
      </div>
      <main id="main" className="shell portal-main">
        {children}
      </main>
      <Footer />
    </>
  );
}
