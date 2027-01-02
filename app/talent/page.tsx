import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { count, eq } from "drizzle-orm";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  domainExpertProofs,
  partnerInquiries,
  user as applicantTable,
} from "@/lib/db/schema";
import { parseStringListJson, resolveConsentState } from "@/lib/consent";
import { isRecruiterResolutionEnabled, isUnifiedRecruitmentEnabled } from "@/lib/p3-flags";
import { pilot } from "@/lib/p5-local";
import { query, recruiter } from "@/lib/p5-bench";
import { talentCard } from "@/lib/talent-card";
import { Brand, Footer } from "@/components/brand";
import { PortalNav } from "@/components/portal-nav";
import { AdminNav } from "@/components/admin-nav";
import { SessionRefresh } from "@/components/session-refresh";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Talent } from "@/components/p5-talent";

export const dynamic = "force-dynamic";

export default async function Page() {
  if (!pilot()) notFound();
  const sessionUser = await requireApplicant(false);
  const isStaff = await recruiter(sessionUser.id);

  let initialProfile:
    | {
        name: string;
        emailVerified: boolean;
        consentState: string;
        consentVersion: string | null;
        skills: string[];
        languages: string[];
        zone: string;
        hours: number | null;
      }
    | undefined;
  let initialOutreach: {
    id: string;
    applicant: string;
    applicantName?: string;
    hours: number;
    state: string;
    created: number;
  }[] = [];

  if (isStaff) {
    const rows = await query(
      `SELECT o.id, o.applicant, a.full_name AS applicant_name, o.hours, o.state, o.created
       FROM p5_outreach o
       LEFT JOIN applicants a ON a.id=o.applicant
       WHERE o.recruiter=?
       ORDER BY o.created DESC
       LIMIT 30`,
      sessionUser.id,
    );
    initialOutreach = rows.map((row) => ({
      id: String(row.id),
      applicant: String(row.applicant),
      applicantName: row.applicant_name ? String(row.applicant_name) : undefined,
      hours: Number(row.hours ?? 0),
      state: String(row.state),
      created: Number(row.created ?? 0),
    }));
  } else {
    const [fresh, p5Rows] = await Promise.all([
      db().query.user.findFirst({ where: eq(applicantTable.id, sessionUser.id) }),
      query(
        "SELECT skills, languages, zone, hours, confirmed FROM p5_profiles WHERE applicant=?",
        sessionUser.id,
      ).catch(() => []),
    ]);
    const p5 = p5Rows[0]?.confirmed && Number(p5Rows[0].confirmed) >= (fresh?.availabilityConfirmedAt?.getTime() ?? 0) ? p5Rows[0] : undefined;
    const consent = fresh
      ? resolveConsentState(fresh)
      : { state: "not_opted_in" as const, privacyNoticeVersion: null };
    const safeList = (raw: unknown, fallback: string[]) => {
      if (typeof raw !== "string") return fallback;
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed)
          ? parsed.filter((v): v is string => typeof v === "string")
          : fallback;
      } catch {
        return fallback;
      }
    };
    initialProfile = {
      name: fresh?.name || sessionUser.name,
      emailVerified: fresh?.emailVerified ?? false,
      consentState: consent.state,
      consentVersion: consent.privacyNoticeVersion,
      skills: safeList(
        p5?.skills,
        fresh ? parseStringListJson(fresh.skillsJson) : [],
      ),
      languages: safeList(
        p5?.languages,
        fresh ? parseStringListJson(fresh.languagesJson) : [],
      ),
      zone: String(p5?.zone || fresh?.timeZone || "Asia/Manila"),
      hours:
        p5?.hours != null
          ? Number(p5.hours)
          : fresh?.availableHoursPerWeek ?? null,
    };
  }

  let pendingCount = 0;
  let pendingProofsCount = 0;
  let newInquiriesCount = 0;
  try {
    if (isStaff) {
      const [row] = await db()
        .select({ total: count() })
        .from(domainExpertProofs)
        .where(eq(domainExpertProofs.status, "pending"));
      pendingProofsCount = Number(row?.total ?? 0);
      const [inqRow] = await db()
        .select({ total: count() })
        .from(partnerInquiries)
        .where(eq(partnerInquiries.status, "new"));
      newInquiriesCount = Number(inqRow?.total ?? 0);
    } else {
      const card = await talentCard(sessionUser.id);
      pendingCount = (card?.assessments.length ?? 0) + (card?.invited.length ?? 0);
    }
  } catch {
    // Fallback counts remain 0 when optional metadata queries fail.
  }

  return (
    <>
      <SessionRefresh />
      <header className="site-header site-header-portal">
        <div className="shell portal-header-row">
          <Brand />
          {isStaff ? (
            <AdminNav
              inline
              talentEnabled
              recruiterResolutionEnabled={isRecruiterResolutionEnabled()}
              pendingProofsCount={pendingProofsCount}
              newInquiriesCount={newInquiriesCount}
            />
          ) : (
            <PortalNav inline pendingCount={pendingCount} />
          )}
          <div className="portal-header-tools">
            <ThemeToggle compact />
            {isStaff ? (
              <Link href="/admin" className="portal-tool-link">
                Admin <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            ) : null}
            <SignOutButton compact />
          </div>
        </div>
      </header>
      <main id="main" className="shell portal-main">
        <Talent
          staff={isStaff}
          unifiedRecruitmentEnabled={isStaff && isUnifiedRecruitmentEnabled()}
          initialProfile={initialProfile}
          initialOutreach={initialOutreach}
        />
      </main>
      <Footer />
    </>
  );
}
