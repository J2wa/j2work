import Link from "next/link";
import { Brand, Footer, PublicHeader } from "@/components/brand";
import { PortalNav } from "@/components/portal-nav";
import { SessionRefresh } from "@/components/session-refresh";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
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
  if (session && pilot() && session.user.role !== "admin") {
    const notice = await db().$client.execute({
      sql: "SELECT 1 FROM talent_active_notices WHERE applicant=? LIMIT 1",
      args: [session.user.id],
    });
    hasNotice = notice.rows.length > 0;
  }
  return (
    <>
      {session ? (
        <header className="site-header">
          <div className="shell header-row">
            <Brand />
            <div className="header-actions">
              {session.user.role === "admin" && (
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
      ) : (
        <PublicHeader />
      )}
      {session && (
        <div className="portal-subnav-bar">
          <SessionRefresh />
          <div className="shell">
            <PortalNav talentEnabled={pilot()} />
          </div>
        </div>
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
