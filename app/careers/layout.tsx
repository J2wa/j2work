import Link from "next/link";
import { Brand, Footer, PublicHeader } from "@/components/brand";
import { PortalNav } from "@/components/portal-nav";
import { SessionRefresh } from "@/components/session-refresh";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { talentCard } from "@/lib/talent-card";
import { noticeTitle, noticeBody } from "@/lib/talent-notice";
import { pilot } from "@/lib/p5-local";

export const dynamic = "force-dynamic";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  let hasNotice = false;
  let pendingCount = 0;
  if (session) {
    if (pilot() && session.user.role !== "admin") {
      const notice = await db().$client.execute({
        sql: "SELECT 1 FROM talent_active_notices WHERE applicant=? LIMIT 1",
        args: [session.user.id],
      });
      hasNotice = notice.rows.length > 0;
    }
    try {
      const card = await talentCard(session.user.id);
      pendingCount = (card?.assessments.length ?? 0) + (card?.invited.length ?? 0);
    } catch {
      pendingCount = 0;
    }
  }
  return (
    <>
      {session ? (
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
      ) : (
        <PublicHeader />
      )}
      <main id="main" className="shell portal-main">
        {hasNotice && (
          <aside className="panel grid gap-3" aria-label={noticeTitle}>
            <strong>{noticeTitle}</strong>
            <p>{noticeBody}</p>
            <div className="flex flex-wrap gap-3">
              <Link className="button secondary small" href="/careers/profile">Review profile and email</Link>
              <Link className="button small" href="/talent">Review availability</Link>
            </div>
          </aside>
        )}
        {children}
      </main>
      <Footer />
    </>
  );
}
