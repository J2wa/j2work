import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { count, eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { domainExpertProofs, partnerInquiries } from "@/lib/db/schema";
import { Brand, Footer } from "@/components/brand";
import { AdminNav } from "@/components/admin-nav";
import { SessionRefresh } from "@/components/session-refresh";
import { SignOutButton } from "@/components/sign-out-button";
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
  let pendingProofsCount = 0;
  let newInquiriesCount = 0;
  try {
    const [row] = await db()
      .select({ total: count() })
      .from(domainExpertProofs)
      .where(eq(domainExpertProofs.status, "pending"));
    pendingProofsCount = Number(row?.total ?? 0);
  } catch {
    pendingProofsCount = 0;
  }
  try {
    const [row] = await db()
      .select({ total: count() })
      .from(partnerInquiries)
      .where(eq(partnerInquiries.status, "new"));
    newInquiriesCount = Number(row?.total ?? 0);
  } catch {
    newInquiriesCount = 0;
  }
  return (
    <>
      <SessionRefresh />
      <header className="site-header site-header-portal">
        <div className="shell portal-header-row">
          <Brand />
          <AdminNav
            inline
            talentEnabled={pilot()}
            recruiterResolutionEnabled={isRecruiterResolutionEnabled()}
            pendingProofsCount={pendingProofsCount}
            newInquiriesCount={newInquiriesCount}
          />
          <div className="portal-header-tools">
            <ThemeToggle compact />
            <Link href="/careers" className="portal-tool-link">
              Careers <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
            <SignOutButton compact />
          </div>
        </div>
      </header>
      <main id="main" className="shell portal-main">
        {children}
      </main>
      <Footer />
    </>
  );
}
