import { Brand, Footer } from "@/components/brand";
import { PortalNav } from "@/components/portal-nav";
import { SessionRefresh } from "@/components/session-refresh";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireApplicant } from "@/lib/auth";
import { talentCard } from "@/lib/talent-card";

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
  const applicant = await requireApplicant(false);
  let pendingCount = 0;
  try {
    const card = await talentCard(applicant.id);
    pendingCount = (card?.assessments.length ?? 0) + (card?.invited.length ?? 0);
  } catch {
    pendingCount = 0;
  }
  return (
    <>
      <header className="site-header site-header-portal">
        <SessionRefresh />
        <div className="shell portal-header-row">
          <Brand />
          <PortalNav inline pendingCount={pendingCount} />
          <div className="portal-header-tools">
            <ThemeToggle compact />
            <SignOutButton compact />
          </div>
        </div>
        <div className="scroll-progress" id="scrollProgress" aria-hidden="true" />
      </header>
      <main id="main" className="shell portal-main">
        {children}
      </main>
      <Footer />
    </>
  );
}
