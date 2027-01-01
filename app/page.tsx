import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  Award,
  BriefcaseBusiness,
  Camera,
  ShieldCheck,
} from "lucide-react";
import { PublicHeader, Footer } from "@/components/brand";
import {
  LandingHeroPanel,
  type HeroTrackSummary,
} from "@/components/landing-hero-panel";
import { OpenRoles } from "@/components/open-roles";
import { RoleRowsSkeleton } from "@/components/role-rows-skeleton";
import { SessionRefresh } from "@/components/session-refresh";
import { getSession } from "@/lib/auth";
import {
  CALIBRATION_DOMAINS,
  getPublicCalibrationExam,
} from "@/lib/calibration-catalog";
import { pilot } from "@/lib/p5-local";
import styles from "./landing-dark.module.css";

export const metadata = { alternates: { canonical: "/" } };
export const dynamic = "force-dynamic";

const whyItems = [
  {
    code: "01 / BEYOND INTERNET DATA",
    tone: "",
    title: "Original reasoning beats scraping",
    description:
      "Frontier models have already ingested the open web. Measurable progress now depends on expert-authored rubrics, edge cases, and multi-step error corrections.",
  },
  {
    code: "02 / HIGH-STAKES ACCURACY",
    tone: "amber",
    title: "Safety cannot be guessed",
    description:
      "Clinical dosing, statutory citations, financial analysis, and safety refusals require licensed domain specialists who catch subtle hallucinations.",
  },
  {
    code: "03 / REGIONAL & MULTIMODAL FLUENCY",
    tone: "emerald",
    title: "Local nuance & visual grounding",
    description:
      "Natural Taglish and SEA speech, local compliance contexts, and complex chart or document QA cannot be reliably evaluated synthetically.",
  },
] as const;

const verificationSteps = [
  {
    code: "01 VAULT",
    icon: Camera,
    title: "Encrypted photo",
    description:
      "Upload a one-time headshot (JPG, PNG, or WebP) stored AES-256-GCM encrypted in ACES private storage — never shown publicly.",
  },
  {
    code: "02 GATE",
    icon: ShieldCheck,
    title: "Two-track access",
    description:
      "Medical and Legal require manual admin proof review (~24–48h). VLM, Speech/VLA, and Languages unlock immediately.",
  },
  {
    code: "03 BADGE",
    icon: Award,
    title: "Calibrate & earn V3 tier",
    description:
      "Pass ≥ 80% to promote immediately to Calibrated with animated V3 credentials displayed on your ACES profile.",
  },
  {
    code: "04 DEPLOY",
    icon: BriefcaseBusiness,
    title: "ACES Workzone invite",
    description:
      "Selected specialists receive an invitation to workplace.acesintelligence.xyz to sign agreements and join assigned pods.",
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
    q: "How are my profile photo, proof documents, and résumé protected?",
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
  const heroTracks: HeroTrackSummary[] = calibrationTracks.map((exam) => ({
    domain: exam.domain,
    title: exam.title,
    shortTitle: exam.shortTitle,
    practiceCode: exam.practiceCode,
    estimatedMinutes: exam.estimatedMinutes,
    passingScore: exam.passingScore,
    summary: exam.summary,
  }));

  return (
    <>
      {session && <SessionRefresh />}
      <PublicHeader accountRole={session?.user.role} surface="dark" />
      <main id="main" className={styles.page}>
        <LandingHeroPanel tracks={heroTracks} signedIn={Boolean(session)} />

        <section
          className={`shell ${styles.rolesSection}`}
          aria-labelledby="open-roles"
        >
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
              <OpenRoles home theme="dark" />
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
        </section>

        {/* Why Human Expertise Is In Demand */}
        <section
          className={`${styles.band} ${styles.bandAlt}`}
          aria-labelledby="why-human-expertise"
        >
          <div className="shell">
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.kicker}>Why Human Expertise</span>
                <h2 id="why-human-expertise">
                  Why frontier AI labs pay for verified human judgment
                </h2>
              </div>
              <p className={styles.sectionLead}>
                Evaluation quality drives model reliability. Every ACES pod
                pairs vetted subject-matter specialists with clear rubrics and
                transparent hourly rates.
              </p>
            </div>
            <div className={styles.whyGrid}>
              {whyItems.map((item) => (
                <article
                  key={item.code}
                  className={`${styles.whyCard} ${
                    item.tone === "amber"
                      ? styles.whyCardAmber
                      : item.tone === "emerald"
                        ? styles.whyCardEmerald
                        : ""
                  }`}
                >
                  <span className={styles.whyCode}>{item.code}</span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4-Step Verification Architecture */}
        <section className={styles.band} aria-labelledby="how-to-apply">
          <div className="shell">
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.kicker}>Security &amp; Process</span>
                <h2 id="how-to-apply">
                  From profile photo to ACES Workzone
                </h2>
              </div>
              <Link
                href={session ? "/careers/profile" : "/signup"}
                className={styles.darkBtnOutline}
              >
                {session ? "My profile" : "Create profile"}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <ol className={styles.stepsGrid}>
              {verificationSteps.map(({ code, icon: Icon, title, description }) => (
                <li key={code} className={styles.stepCard}>
                  <span className={styles.stepMeta}>
                    <span>{code}</span>
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Calibration Tracks & Talent Pool Split */}
        <section
          className={`${styles.band} ${styles.bandAlt}`}
          aria-label="Assessments and talent pool"
        >
          <div className={`shell ${styles.tracksGrid}`}>
            <article id="calibration-tracks" className={styles.trackPanel}>
              <span className={styles.kicker}>Assessments</span>
              <h2>Domain Calibration tracks</h2>
              <p>
                Preview the 4 specialist assessment tracks (Medical, Legal,
                Multimodal QA, and Speech &amp; VLA). Sample scenarios stay
                collapsed so you can scan active roles first.
              </p>
              <details className={styles.sampleCollapse}>
                <summary>View sample scenarios</summary>
                <div className={styles.sampleList}>
                  {calibrationTracks.map((exam) => {
                    const preview = exam.questions[0];
                    const snippet = preview
                      ? preview.scenario.replace(/\s+/g, " ").slice(0, 140) +
                        (preview.scenario.length > 140 ? "…" : "")
                      : "";
                    return (
                      <div key={exam.domain} className={styles.sampleBox}>
                        <small>
                          {exam.title} · ~{exam.estimatedMinutes} min
                        </small>
                        {snippet}
                      </div>
                    );
                  })}
                </div>
              </details>
              <div className={styles.panelFooter}>
                <Link href="/assessments" className={styles.darkBtnOutline}>
                  <Award size={15} aria-hidden="true" />
                  Explore assessments
                </Link>
              </div>
            </article>

            <article id="specialist-pool" className={styles.trackPanel}>
              <span className={styles.kicker}>Talent Pool</span>
              <h2>Help AI understand your field</h2>
              <p>
                Not seeing an exact match today? Join the talent pool with a
                full applicant profile or submit a quick specialist registration
                for Medicine, Law, Engineering, Finance, Languages, and more.
              </p>
              <p>
                Joining through the talent pool explains what is saved, whether
                an account is created, and how future matching consent works.
              </p>
              <div className={styles.panelFooter}>
                <Link
                  href={session ? "/careers/expertise" : "/talent-pool"}
                  className={styles.darkBtnOutline}
                >
                  Join the talent pool
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="careers-faq"
          className={styles.band}
          aria-labelledby="careers-faq-heading"
        >
          <div className={`shell ${styles.faqLayout}`}>
            <div className={styles.faqHeading}>
              <span className={styles.kicker}>FAQ</span>
              <h2 id="careers-faq-heading">Questions candidates ask</h2>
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
      </main>
      <Footer />
    </>
  );
}
