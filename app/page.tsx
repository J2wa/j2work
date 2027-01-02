import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { PublicHeader, Footer } from "@/components/brand";
import { LandingHeroPanel } from "@/components/landing-hero-panel";
import { OpenRoles } from "@/components/open-roles";
import { RoleRowsSkeleton } from "@/components/role-rows-skeleton";
import { SessionRefresh } from "@/components/session-refresh";
import { VerificationBadge } from "@/components/verification-badge";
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

const processSteps = [
  {
    code: "01 · VAULT",
    title: "Upload your photo",
    description: "A one-time headshot, encrypted with AES-256-GCM.",
  },
  {
    code: "02 · GATE",
    title: "Verify if needed",
    description:
      "Medical and Legal proofs are reviewed by a person. Other tracks open right away.",
  },
  {
    code: "03 · BADGE",
    title: "Pass calibration",
    description: "Score at least 80% to earn your Calibrated badge.",
  },
  {
    code: "04 · DEPLOY",
    title: "Get your invite",
    description: "Selected specialists are invited to ACES Workzone.",
  },
];

const whyItems = [
  {
    title: "Original reasoning",
    description:
      "Models need fresh expert thinking, which scraped data can't supply.",
  },
  {
    title: "High-stakes accuracy",
    description: "Medical and legal work calls for licensed specialists.",
  },
  {
    title: "Regional fluency",
    description:
      "Local language and multimodal skill catch what others miss.",
  },
];

const faqs = [
  {
    q: "Who can apply and where can I work from?",
    a: "Most ACES roles are remote. Eligible countries, languages, and credential requirements are listed directly on each role.",
  },
  {
    q: "What equipment and internet setup do I need?",
    a: "A reliable laptop or desktop, modern browser, and stable internet. Audio, voice, and capture projects list microphone, headphones, or camera needs upfront.",
  },
  {
    q: "How do pay rates and payment terms work?",
    a: "Roles display PHP or USD hourly ranges or project payment bases when set. When terms are pending, ACES shares them before you accept an assignment.",
  },
  {
    q: "Why do Medical and Legal require proof before the assessment?",
    a: "High-stakes clinical and legal evaluations require verified practitioners. Upload any supporting proof (redacted license/PRC/Bar ID, hospital or firm badge, diploma, or public registry link) for manual admin review before unlocking MED-2026 or LEG-2026. Non-domain tracks like VLM, Speech/VLA, and Languages unlock immediately.",
  },
  {
    q: "How are my photo, proof documents and résumé protected?",
    a: "Your profile photo and domain proof files are encrypted with AES-256-GCM inside private ACES storage and accessible only to you and authorized ACES reviewers. Résumés are stored privately, and talent-pool matching requires explicit, versioned consent you can withdraw anytime.",
  },
  {
    q: "What happens after I am shortlisted or hired?",
    a: "When selected for assignment, you receive an invitation email for ACES Workzone (workplace.acesintelligence.xyz) to activate your account, sign your agreement, and access assigned projects.",
  },
];

export default async function Home() {
  const session = process.env.TURSO_DATABASE_URL ? await getSession() : null;
  const admin = session?.user.role === "admin";
  const calibrationTracks = CALIBRATION_DOMAINS.map((domain) =>
    getPublicCalibrationExam(domain),
  );

  return (
    <>
      {session && <SessionRefresh />}
      <PublicHeader accountRole={session?.user.role} />
      <main id="main" className={styles.page}>
        {/* 1. Radiant Cobalt Hero + Speech Eval Sample Card + Dual-Row Badge Marquee */}
        <LandingHeroPanel signedIn={Boolean(session)} />

        {/* 2. Assessment Tracks */}
        <section
          id="calibration-tracks"
          className={styles.tracksBand}
          aria-labelledby="assessment-tracks-heading"
        >
          <div className="shell">
            <div className={styles.sectionHead}>
              <div>
                <h2 id="assessment-tracks-heading">
                  Pick your assessment track
                </h2>
                <p className={styles.sectionLead}>
                  About 15 minutes each. Score 80% or higher to reach Calibrated
                  status.
                </p>
              </div>
              <Link href="/assessments" className={styles.outlineBtn}>
                View all details
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>

            <div className={styles.tracksGrid}>
              {calibrationTracks.map((exam) => {
                const needsProof = isDomainProofRequired(exam.domain);
                const meta = trackDemand[exam.domain];
                const href = session
                  ? `/calibration?domain=${exam.domain}`
                  : `/signup?next=${encodeURIComponent(`/calibration?domain=${exam.domain}`)}`;
                return (
                  <article key={exam.domain} className={styles.trackCard}>
                    <div className={styles.trackTop}>
                      <div className={styles.trackIdentity}>
                        <VerificationBadge
                          variant="token"
                          kind="domain"
                          id={mapCalibrationDomainToBadgeId(exam.domain)}
                          tier="verified_specialist"
                          size={38}
                        />
                        <span className={styles.trackCode}>
                          {exam.practiceCode}
                        </span>
                      </div>
                      <span className={styles.demandPill}>{meta.badge}</span>
                    </div>
                    <h3>{exam.title}</h3>
                    <p>{meta.shortDesc}</p>
                    <Link
                      href={href}
                      className={
                        needsProof ? styles.gateProof : styles.gateInstant
                      }
                    >
                      <span>
                        {needsProof
                          ? "Proof review first, 24–48h"
                          : "Unlocks immediately"}
                      </span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. Live Database-Backed Open Roles */}
        <section
          className={styles.rolesBand}
          aria-labelledby="open-roles"
        >
          <div className="shell">
            {process.env.TURSO_DATABASE_URL ? (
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
            )}
            {pilot() && admin ? (
              <div className={styles.poolBar}>
                <span>Recruiter tools</span>
                <Link className="text-link" href="/admin">
                  Open admin dashboard
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            ) : null}
          </div>
        </section>

        {/* 4. 4-Step Process + Elevated 3-Column Why Human Expertise Bento */}
        <section
          id="how-to-apply"
          className={styles.processBand}
          aria-labelledby="process-heading"
        >
          <div className={`shell ${styles.processInner}`}>
            <div className={styles.sectionHead}>
              <h2 id="process-heading">From profile to first project</h2>
              <Link
                href={session ? "/careers/profile" : "/signup"}
                className={styles.outlineBtn}
              >
                {session ? "My profile" : "Create profile"}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>

            <ol className={styles.stepsGrid}>
              {processSteps.map((step, idx) => (
                <li
                  key={step.code}
                  className={`${styles.stepCard}${idx === processSteps.length - 1 ? ` ${styles.stepCardAccent}` : ""}`}
                >
                  <span className={styles.stepCode}>{step.code}</span>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </li>
              ))}
            </ol>

            <div
              id="why-human-expertise"
              className={styles.whyBanner}
              aria-label="Why human expertise matters"
            >
              {whyItems.map((item) => (
                <div key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Split FAQ */}
        <section
          id="careers-faq"
          className={styles.faqBand}
          aria-labelledby="careers-faq-heading"
        >
          <div className={`shell ${styles.faqLayout}`}>
            <div className={styles.faqHeading}>
              <h2 id="careers-faq-heading">Before you apply</h2>
              <p>
                Clear answers about eligibility, pay terms, encrypted proof
                review, and ACES Workzone onboarding.
              </p>
            </div>
            <div className={styles.faqList}>
              {faqs.map(({ q, a }) => (
                <details className={styles.faqItem} key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Radiant Cobalt Talent Pool CTA Band */}
        <section
          id="specialist-pool"
          className={styles.joinBand}
          aria-labelledby="join-pool-heading"
        >
          <div className={`shell ${styles.joinInner}`}>
            <div>
              <h2 id="join-pool-heading">No matching role yet?</h2>
              <p>
                Join the talent pool with your profile — Medicine, Law,
                Engineering, Finance, Languages, and more.
              </p>
            </div>
            <Link
              href={session ? "/careers/expertise" : "/talent-pool"}
              className={styles.joinBtn}
            >
              Join the talent pool
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
