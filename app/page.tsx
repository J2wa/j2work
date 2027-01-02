import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { PublicHeader, Footer } from "@/components/brand";
import {
  LandingExperience,
  type LandingTrackCardItem,
} from "@/components/landing-experience";
import { OpenRoles } from "@/components/open-roles";
import { RoleRowsSkeleton } from "@/components/role-rows-skeleton";
import { SessionRefresh } from "@/components/session-refresh";
import { getSession } from "@/lib/auth";
import { isDomainProofRequired } from "@/lib/assessment-gates";
import {
  CALIBRATION_DOMAINS,
  getPublicCalibrationExam,
  type CalibrationDomain,
} from "@/lib/calibration-catalog";
import { pilot } from "@/lib/p5-local";
import { mapCalibrationDomainToBadgeId } from "@/lib/verification-badges";
import styles from "./landing-dark.module.css";

export const metadata = { alternates: { canonical: "/" } };
export const dynamic = "force-dynamic";

const trackDemand: Record<
  CalibrationDomain,
  { badge: string; shortDesc: string }
> = {
  medical_clinical: {
    badge: "HIGH",
    shortDesc: "Clinical notes and ECG-style reasoning scenarios.",
  },
  legal_compliance: {
    badge: "HIGH",
    shortDesc: "Review AI-written legal memos and verify citations.",
  },
  vlm_multimodal: {
    badge: "HIRING",
    shortDesc: "Chart, margin-data and finance reasoning checks.",
  },
  speech_vla: {
    badge: "OPEN",
    shortDesc:
      "Side-by-side voice comparisons on a 7-point scale, plus egocentric vision tasks.",
  },
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawMode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const initialMode = rawMode === "partners" ? "partners" : "experts";

  const session = process.env.TURSO_DATABASE_URL ? await getSession() : null;
  const admin = session?.user.role === "admin";
  const calibrationTracks: LandingTrackCardItem[] = CALIBRATION_DOMAINS.map(
    (domain) => {
      const exam = getPublicCalibrationExam(domain);
      const meta = trackDemand[domain];
      return {
        domain,
        title: exam.title,
        practiceCode: exam.practiceCode,
        badgeId: mapCalibrationDomainToBadgeId(domain),
        needsProof: isDomainProofRequired(domain),
        demandBadge: meta.badge,
        shortDesc: meta.shortDesc,
      };
    },
  );

  const openRolesSlot = process.env.TURSO_DATABASE_URL ? (
    <Suspense
      fallback={
        <>
          <h2 id="open-roles" className={styles.rolesFallbackTitle}>
            Open roles
          </h2>
          <RoleRowsSkeleton variant="grid" />
        </>
      }
    >
      <OpenRoles home />
    </Suspense>
  ) : (
    <>
      <h2 id="open-roles" className={styles.rolesFallbackTitle}>
        Open roles
      </h2>
      <p className={styles.rolesEmpty}>
        Openings are temporarily unavailable. Please check back soon.
      </p>
    </>
  );

  const adminToolsSlot =
    pilot() && admin ? (
      <div className={styles.poolBar}>
        <span>Recruiter tools</span>
        <Link className="text-link" href="/admin">
          Open admin dashboard
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    ) : null;

  return (
    <>
      {session && <SessionRefresh />}
      <PublicHeader accountRole={session?.user.role} />
      <LandingExperience
        initialMode={initialMode}
        signedIn={Boolean(session)}
        calibrationTracks={calibrationTracks}
        openRolesSlot={openRolesSlot}
        adminToolsSlot={adminToolsSlot}
      />
      <Footer />
    </>
  );
}
