import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowDown,
  ArrowRight,
  AudioLines,
  Award,
  BriefcaseBusiness,
  Languages,
  ListChecks,
  ScanLine,
  Send,
  UserRoundPlus,
} from "lucide-react";
import { PublicHeader, Footer } from "@/components/brand";
import { OpenRoles } from "@/components/open-roles";
import { RoleRowsSkeleton } from "@/components/role-rows-skeleton";
import { SessionRefresh } from "@/components/session-refresh";
import { getSession } from "@/lib/auth";
import {
  CALIBRATION_DOMAINS,
  getPublicCalibrationExam,
} from "@/lib/calibration-catalog";
import { pilot } from "@/lib/p5-local";
import styles from "./roles-footer.module.css";

export const metadata = { alternates: { canonical: "/" } };
export const dynamic = "force-dynamic";

const steps = [
  {
    icon: UserRoundPlus,
    title: "Create profile",
    description:
      "Add your interests and availability. Upload a résumé only when a role asks for one.",
  },
  {
    icon: Send,
    title: "Apply & review",
    description:
      "Confirm your details and optional note before submitting, then keep your receipt in My applications.",
  },
  {
    icon: ListChecks,
    title: "Review & assessment",
    description:
      "Our team reviews your submission and requests any needed assessment inside your account.",
  },
  {
    icon: BriefcaseBusiness,
    title: "ACES Workzone invite",
    description:
      "Selected hires receive an ACES Workzone invitation email to sign agreements and start work.",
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
    q: "What is the difference between Open roles, the Talent pool, and Assessments?",
    a: "Open roles are active listings you can apply to with an account. The Talent pool lets you express interest for future projects (full profile or quick specialist registration). Assessments are short Domain Calibration tracks inside your account.",
  },
  {
    q: "How is my résumé and personal information protected?",
    a: "Your résumé is stored in private storage accessible only to authorized ACES recruitment staff. Talent-pool matching requires explicit, versioned consent that you can change at any time.",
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
      <main id="main">
        <section className={styles.hero} aria-labelledby="careers-title">
          <div className={`shell ${styles.intro}`}>
            <div className={styles.copy}>
              <span className={styles.kicker}>
                Careers at ACES Intelligence
              </span>
              <h1 id="careers-title">
                Find AI projects that fit <em>your skills.</em>
              </h1>
              <p>
                Evaluate AI responses, record conversations, contribute data or
                review work in your field.
              </p>
              <div className={styles.actions}>
                <a href="#open-roles" className="button">
                  Browse open roles <ArrowDown size={17} aria-hidden="true" />
                </a>
                <Link
                  href={session ? "/careers/expertise" : "/talent-pool"}
                  className="button secondary"
                >
                  Join the talent pool
                </Link>
              </div>
            </div>
            <div className={styles.network} aria-hidden="true">
              {/* Orthographic projection centered on Asia using Natural Earth land outlines. */}
              <Image
                src="/global-network.avif"
                alt=""
                width={1330}
                height={998}
                unoptimized
                preload
              />
              <span>
                <AudioLines />
              </span>
              <span>
                <Languages />
              </span>
              <span>
                <ScanLine />
              </span>
            </div>
          </div>
        </section>

        <section
          className={`shell ${styles.roles}`}
          aria-labelledby="open-roles"
        >
          {process.env.TURSO_DATABASE_URL ? (
            <Suspense
              fallback={
                <>
                  <h2 id="open-roles">Open roles</h2>
                  <RoleRowsSkeleton variant="grid" />
                </>
              }
            >
              <OpenRoles home />
            </Suspense>
          ) : (
            <>
              <h2 id="open-roles">Open roles</h2>
              <p className="empty-roles">
                Openings are temporarily unavailable. Please check back soon.
              </p>
            </>
          )}
          {pilot() && admin ? (
            <div className={styles.pool}>
              <span>Recruiter tools</span>
              <Link className="text-link" href="/admin">
                Open admin dashboard
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          ) : null}
        </section>

        {/* Short "How it works" directly below results */}
        <section
          className={`${styles.band} ${styles.bandAlt}`}
          aria-labelledby="how-to-apply"
        >
          <div className="shell">
            <div className="section-header">
              <div>
                <span className={styles.kicker}>How it works</span>
                <h2 id="how-to-apply" className="mt-2">
                  From application to ACES Workzone
                </h2>
              </div>
              <Link
                href={session ? "/careers/profile" : "/signup"}
                className="button secondary small"
              >
                {session ? "My profile" : "Create profile"}{" "}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <ol className={styles.compactSteps}>
              {steps.map(({ icon: Icon, title, description }, index) => (
                <li key={title}>
                  <Icon size={20} aria-hidden="true" />
                  <h3>
                    {index + 1}. {title}
                  </h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Compact Assessments & Talent Pool summary cards */}
        <section className={styles.band} aria-label="Assessments and talent pool">
          <div className={`shell ${styles.homeSummaryGrid}`}>
            <article
              id="calibration-tracks"
              className="panel flex flex-col gap-3"
            >
              <span className={styles.kicker}>Assessments</span>
              <h2 className="text-2xl">Domain Calibration tracks</h2>
              <p className="text-muted">
                Preview the 4 specialist assessment tracks (Medical, Legal,
                Multimodal QA, and Speech &amp; VLA). Sample scenarios are
                collapsed below so this page stays easy to scan.
              </p>
              <details className="sample-collapse">
                <summary>View sample scenarios</summary>
                <div className="grid gap-3 mt-3">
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
              <div className="mt-auto pt-2 flex flex-wrap gap-3">
                <Link href="/assessments" className="button secondary small">
                  <Award size={15} aria-hidden="true" /> Explore assessments
                </Link>
              </div>
            </article>

            <article
              id="specialist-pool"
              className="panel flex flex-col gap-3"
            >
              <span className={styles.kicker}>Talent pool</span>
              <h2 className="text-2xl">Help AI understand your field</h2>
              <p className="text-muted">
                Not seeing an exact match today? Join the talent pool with a
                full applicant profile or submit a quick specialist registration
                for Medicine, Law, Engineering, Finance, Languages, and more.
              </p>
              <p className="text-sm text-muted">
                Joining through the talent pool page explains what is saved,
                whether an account is created, and how future matching consent
                works.
              </p>
              <div className="mt-auto pt-2 flex flex-wrap gap-3">
                <Link
                  href={session ? "/careers/expertise" : "/talent-pool"}
                  className="button secondary small"
                >
                  Join the talent pool{" "}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* Compact FAQ */}
        <section
          id="careers-faq"
          className={`${styles.band} ${styles.bandAlt}`}
          aria-labelledby="careers-faq-heading"
        >
          <div className="shell">
            <div className={styles.bandHead}>
              <div>
                <span className={styles.kicker}>FAQ</span>
                <h2 id="careers-faq-heading">Questions candidates ask</h2>
              </div>
              <p>
                Quick answers about eligibility, pay terms, privacy, and ACES
                Workzone onboarding.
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
