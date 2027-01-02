import Link from "next/link";

import {
  ArrowRight,
  Award,
  BriefcaseBusiness,
  Camera,
  ShieldCheck,
} from "lucide-react";
import { PublicHeader, Footer } from "@/components/brand";
import { LandingHeroPanel } from "@/components/landing-hero-panel";
import { OpenRoles } from "@/components/open-roles";

import { SessionRefresh } from "@/components/session-refresh";
import { getSession } from "@/lib/auth";
import {
  CALIBRATION_DOMAINS,
  getPublicCalibrationExam,
} from "@/lib/calibration-catalog";
import { pilot } from "@/lib/p5-local";
import styles from "./landing-dark.module.css";

export const metadata = {
  description:
    "Find remote AI jobs in speech evaluation, language, creative work and data collection. Search ACES Intelligence openings by location, skills and language.",
  alternates: { canonical: "/" },
};
export const dynamic = "force-dynamic";

const verificationSteps = [
  {
    code: "01",
    icon: BriefcaseBusiness,
    title: "Choose a role",
    description:
      "Check the languages, location, equipment and schedule. Review the pay terms and any trial requirements.",
  },
  {
    code: "02",
    icon: ShieldCheck,
    title: "Check eligibility",
    description:
      "Create a profile. If the role requires verification, complete the matching assessment and wait for approval.",
  },
  {
    code: "03",
    icon: Camera,
    title: "Apply",
    description:
      "Add the requested résumé or samples, review your answers and submit. Some projects include a separate skills test.",
  },
  {
    code: "04",
    icon: Award,
    title: "Track your application",
    description:
      "Follow the decision in My applications. Selected contributors receive an invitation to ACES Workzone.",
  },
];

const faqs = [
  {
    q: "Is verification required to apply?",
    a: "Verification is optional at signup. The six regional English audio evaluator roles require approval of your CV, spoken introduction and four readings before you apply. Identity and residence documents are optional for these roles. General assessments do not replace this check.",
  },
  {
    q: "Can I save roles or get alerts?",
    a: "Use the bookmark next to a role to save it in this browser. Turn on job alerts in your profile if you would like to receive invitations for future opportunities. You can withdraw consent there at any time.",
  },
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
    a: "High-stakes clinical and legal evaluations require verified practitioners. Upload any supporting proof (redacted license/PRC/Bar ID, hospital or firm badge, diploma, or public registry link) for manual admin review before taking the medical or legal assessment.",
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
  return (
    <>
      {session && <SessionRefresh />}
      <PublicHeader accountRole={session?.user.role} />
      <main id="main" data-careers-home="" className={styles.page}>
        {process.env.TURSO_DATABASE_URL ? (
          <OpenRoles home />
        ) : (
          <>
            <LandingHeroPanel />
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
        <section className={styles.band} aria-labelledby="how-to-apply">
          <div className="shell">
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.kicker}>Getting started</span>
                <h2 id="how-to-apply">How to apply</h2>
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
              {verificationSteps.map(
                ({ code, icon: Icon, title, description }) => (
                  <li key={code} className={styles.stepCard}>
                    <span className={styles.stepMeta}>
                      <span>{code}</span>
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </li>
                ),
              )}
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
              <h2>Practice a skills assessment</h2>
              <p>
                Try sample tasks in medicine, law, image review and speech. Your
                profile shows the credentials you earn. Each job lists its own
                requirements.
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
                        <Link
                          className="text-link"
                          href={
                            session
                              ? `/calibration?domain=${exam.domain}`
                              : `/signup?next=${encodeURIComponent("/calibration?domain=" + exam.domain)}`
                          }
                        >
                          Open {exam.shortTitle} assessment →
                        </Link>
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
              <h2>Get updates about future work</h2>
              <p>
                Not seeing an exact match today? Join the talent pool with a
                full applicant profile or submit a quick specialist registration
                for Medicine, Law, Engineering, Finance, Languages, and more.
              </p>
              <p>
                Email invitations are optional. Choose whether ACES can match
                you to new openings and contact you. You can change this in your
                profile.
              </p>
              <div className={styles.panelFooter}>
                <Link
                  href={session ? "/careers/expertise" : "/talent-pool"}
                  className={styles.darkBtnOutline}
                >
                  {session ? "Manage expertise" : "Join the talent pool"}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
              {session && (
                <Link
                  className="text-link mt-4"
                  href="/careers/profile#talent-pool-consent"
                >
                  Manage job alerts →
                </Link>
              )}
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
                Need help with a recording, document or timed assessment?
                Contact our recruitment team.
              </p>
              <a
                className="text-link"
                href="mailto:careers@acesintelligence.xyz"
              >
                careers@acesintelligence.xyz
              </a>
              <div>
                <Link className="text-link" href="/privacy">
                  Applicant privacy →
                </Link>
              </div>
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
