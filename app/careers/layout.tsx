import Link from "next/link";
import { Brand, Footer, PublicHeader } from "@/components/brand";
import { PortalNav } from "@/components/portal-nav";
import { SessionRefresh } from "@/components/session-refresh";
import { getSession } from "@/lib/auth";
import { pilot } from "@/lib/p5-local";

export const dynamic = "force-dynamic";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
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
        {children}
      </main>
      <Footer />
    </>
  );
}
