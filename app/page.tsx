import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowDown,
  ArrowRight,
  AudioLines,
  Award,
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  Globe,
  Languages,
  ListChecks,
  Lock,
  ScanLine,
  Send,
  ShieldCheck,
  Sparkles,
  UserRoundPlus,
  Wallet,
} from "lucide-react";
import { PublicHeader, Footer } from "@/components/brand";
import { OpenRoles } from "@/components/open-roles";
import { RoleRowsSkeleton } from "@/components/role-rows-skeleton";
import { SessionRefresh } from "@/components/session-refresh";
import { SpecialistPoolForm } from "@/components/specialist-pool-form";
import { getSession } from "@/lib/auth";
import {
  CALIBRATION_DOMAINS,
  QUALITY_TIERS,
  QUALITY_TIER_LABELS,
  getPublicCalibrationExam,
} from "@/lib/calibration-catalog";
import { pilot } from "@/lib/p5-local";
import styles from "./roles-footer.module.css";

export const metadata = { alternates: { canonical: "/" } };
export const dynamic = "force-dynamic";

const specialistDomainsPreview = [
  "Medicine & Healthcare",
  "Software Engineering & CS",
  "Law & Compliance",
  "Finance & Accounting",
  "Math, Physics & Sciences",
  "Linguistics & Editorial",
];

const domainCredentials: Record<string, string> = {
  medical_clinical: "PRC MDs, RNs, PTs & RPhs",
  legal_compliance: "Bar-admitted attorneys & legal analysts",
  vlm_multimodal: "Multimodal QA leads, CPAs & analysts",
  speech_vla: "Linguists, native Taglish speakers & VLA annotators",
};

const evpCards = [
  {
    icon: Sparkles,
    title: "Real practitioner work",
    description:
      "Evaluate frontier AI outputs with domain judgment and written rationales under the ACES Lens Method—never repetitive clickwork.",
  },
  {
    icon: Wallet,
    title: "Clear hourly pay",
    description:
      "PHP and USD hourly ranges are shown directly on open roles, with structured payout tracking and contractor or full-time options.",
  },
  {
    icon: Clock,
    title: "Flexible global shifts",
    description:
      "Pick schedules that match your life—Manila Overnight, US Overlap (PH evening), or asynchronous flexible project windows.",
  },
  {
    icon: Lock,
    title: "Privacy-first & NDA-ready",
    description:
      "Resumes stay in private encrypted storage with explicit versioned consent. Client work is governed by strict NDAs.",
  },
];

const steps = [
  {
    icon: UserRoundPlus,
    title: "Create profile",
    description:
      "Choose your interests and availability. Add a résumé if your project needs one.",
  },
  {
    icon: Send,
    title: "Apply or calibrate",
    description:
      "Apply to open roles in one click and optionally complete a Domain Calibration track.",
  },
  {
    icon: ShieldCheck,
    title: "Review & verify",
    description:
      "Our team reviews your experience, verifies credentials, and prepares NDA readiness.",
  },
  {
    icon: ListChecks,
    title: "Workplace invite",
    description:
      "Shortlisted hires receive an ACES Workplace onboarding link to activate and sign agreements.",
  },
  {
    icon: BriefcaseBusiness,
    title: "Start paid work",
    description:
      "Claim tasks, log time, review guidelines, and track payouts inside ACES Workplace.",
  },
];

const faqs = [
  {
    q: "Who can apply and where can I work from?",
    a: "Most ACES roles are 100% remote. We collaborate with specialists based across the Philippines and worldwide depending on language, timezone, and credential requirements listed on each role.",
  },
  {
    q: "What equipment and internet setup do I need?",
    a: "A reliable laptop or desktop computer, a modern browser, a stable internet connection, and headphones for speech or audio projects. Specialized capture projects list phone or camera requirements upfront.",
  },
  {
    q: "How do pay rates, schedules, and payouts work?",
    a: "Open roles display PHP or USD hourly ranges when available, and projects use either task-based, video-hour, or working-hour pay. Shift windows include Manila Overnight, US Overlap, and Flexible schedules. Once onboarded, approved work and payout details are tracked inside ACES Workplace.",
  },
  {
    q: "What is the difference between Open Roles, the Specialist Pool, and Calibration?",
    a: "Open Roles are active openings you can apply to immediately with an account. Each role lists its own requirements. The quick Specialist Pool form lets domain experts register interest without creating an account first. Domain Calibration is a 15-minute rubric assessment inside your account that unlocks higher specialist tiers.",
  },
  {
    q: "How is my resume and personal information protected?",
    a: "Your resume is stored in private storage accessible only to authorized ACES recruitment staff. Talent-pool matching requires explicit, versioned consent that you can withdraw at any time without affecting active job applications.",
  },
  {
    q: "What happens after I am shortlisted or hired?",
    a: "When approved for a project, you will receive an onboarding email inviting you to ACES Workplace (workplace.acesintelligence.xyz) to activate your account, sign your agreement electronically, add payout details, and access assigned projects.",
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
                Remote work that
                <br /> makes <em>AI better.</em>
              </h1>
              <p>
                Bring your language skills, technical knowledge or industry
                experience to AI projects around the world.
              </p>
              <div className={styles.actions}>
                <a href="#open-roles" className="button">
                  Explore open roles <ArrowDown size={17} aria-hidden="true" />
                </a>
                <Link href={session?"/careers/expertise":"/signup?intent=talent-pool"} className="button secondary">Join the talent pool</Link>
                <a href="#specialist-pool" className="text-link">Quick specialist registration</a>
              </div>
              <ul className={styles.proofStrip} aria-label="ACES Careers highlights">
                <li>
                  <Globe size={15} aria-hidden="true" /> 100% remote &amp; flexible
                </li>
                <li>
                  <Wallet size={15} aria-hidden="true" /> PHP &amp; USD hourly rates
                </li>
                <li>
                  <Award size={15} aria-hidden="true" /> 4 calibration tracks
                </li>
                <li>
                  <CheckCircle2 size={15} aria-hidden="true" /> Direct ACES Workplace onboarding
                </li>
              </ul>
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
          {pilot() && (
            <div className={styles.pool}>
              <span>
                {admin ? "Recruiter tools" : "Interested in future projects?"}
              </span>
              <Link className="text-link" href="/talent">
                {admin
                  ? "Open talent bench"
                  : session
                    ? "Manage talent pool profile"
                    : "Join the ACES Talent Pool"}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>

        {/* Why ACES / EVP & Pay Transparency */}
        <section
          id="why-aces"
          className={`${styles.band} ${styles.bandAlt}`}
          aria-labelledby="why-aces-heading"
        >
          <div className="shell">
            <div className={styles.bandHead}>
              <div>
                <span className={styles.kicker}>Why ACES</span>
                <h2 id="why-aces-heading">Built for experts who care about quality.</h2>
              </div>
              <p>
                Whether you are a clinician, attorney, linguist, engineer, or QA
                specialist, our workflows respect your judgment and compensate
                rigorous review clearly.
              </p>
            </div>
            <div className={styles.evpGrid}>
              {evpCards.map(({ icon: Icon, title, description }) => (
                <article className={styles.evpCard} key={title}>
                  <Icon size={22} aria-hidden="true" />
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Public Domain Calibration Spotlights */}
        <section
          id="calibration-tracks"
          className={styles.band}
          aria-labelledby="calibration-heading"
        >
          <div className="shell">
            <div className={styles.bandHead}>
              <div>
                <span className={styles.kicker}>Domain calibration</span>
                <h2 id="calibration-heading">Preview the specialist tracks.</h2>
              </div>
              <p>
                Take a short scenario-based rubric assessment inside your
                account to qualify faster for specialist pods and higher tiers.
              </p>
            </div>
            <div className={styles.tierStrip} aria-label="Specialist tier progression">
              <strong>Tier progression:</strong>
              {QUALITY_TIERS.map((tier, idx) => (
                <span key={tier} className="inline-flex items-center gap-2">
                  <span className={styles.tierPill}>
                    {QUALITY_TIER_LABELS[tier]}
                  </span>
                  {idx < QUALITY_TIERS.length - 1 ? (
                    <ArrowRight size={13} aria-hidden="true" />
                  ) : null}
                </span>
              ))}
            </div>
            <div className={styles.trackGrid}>
              {calibrationTracks.map((exam) => {
                const preview = exam.questions[0];
                const snippet = preview
                  ? preview.scenario.replace(/\s+/g, " ").slice(0, 175) +
                    (preview.scenario.length > 175 ? "…" : "")
                  : "";
                return (
                  <article className={styles.trackCard} key={exam.domain}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={styles.trackMeta}>
                        {exam.practiceCode} · ~{exam.estimatedMinutes} min
                      </span>
                      <span className="status-badge">Pass ≥{exam.passingScore}%</span>
                    </div>
                    <h3>{exam.title}</h3>
                    <p>{exam.summary}</p>
                    <p className="text-sm text-muted">
                      <strong>Target profiles:</strong>{" "}
                      {domainCredentials[exam.domain]}
                    </p>
                    {preview ? (
                      <div className={styles.sampleBox}>
                        <small>Sample scenario · {preview.tag}</small>
                        {snippet}
                      </div>
                    ) : null}
                    <Link
                      className="text-link"
                      href={session ? "/calibration" : "/signup?next=/calibration"}
                    >
                      {session
                        ? "Start calibration track"
                        : "Create profile to calibrate"}{" "}
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Domain Specialist Talent Pool */}
        <section
          id="specialist-pool"
          className={`specialist-band ${styles.specialists}`}
          aria-labelledby="specialist-heading"
        >
          <div className="shell specialist-grid">
            <div className="specialist-pitch">
              <span className="specialist-eyebrow">Domain specialist pool</span>
              <h2 id="specialist-heading">
                Help AI understand{" "}
                <span className="accent-serif accent-serif-light">
                  your field.
                </span>
              </h2>
              <p className="specialist-lead">
                Review AI answers in your field, identify mistakes, and explain
                what a strong response should include. Share your credentials
                for projects that match your specialty.
              </p>

              <div className="specialist-domains-box">
                <h3>Areas of expertise</h3>
                <ul className="specialist-domains-list">
                  {specialistDomainsPreview.map((domain) => (
                    <li key={domain}>{domain}</li>
                  ))}
                </ul>
              </div>

              <dl className="specialist-highlights">
                <div>
                  <dt>Flexible schedule</dt>
                  <dd>Remote project-based, part-time, or full-time options</dd>
                </div>
                <div>
                  <dt>Project invitations</dt>
                  <dd>
                    Our team contacts you when your expertise matches a project.
                  </dd>
                </div>
              </dl>

              <p className={styles.poolClarifier}>
                Want 1-click applications, calibration tiering, and live status
                tracking right away?{" "}
                <Link href={session ? "/careers/profile" : "/signup"}>
                  {session
                    ? "Open your applicant profile"
                    : "Create a full applicant profile"}
                </Link>{" "}
                instead of submitting quick interest only.
              </p>
            </div>

            <div>
              <SpecialistPoolForm />
            </div>
          </div>
        </section>

        <section
          className={`shell ${styles.steps}`}
          aria-labelledby="how-to-apply"
        >
          <div className="section-header">
            <h2 id="how-to-apply">From application to ACES Workplace</h2>
            <Link
              href={session ? "/careers/profile" : "/signup"}
              className="button small"
            >
              {session ? "My profile" : "Create profile"}{" "}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <ol>
            {steps.map(({ icon: Icon, title, description }, index) => (
              <li key={title}>
                <Icon size={22} aria-hidden="true" />
                <h3>
                  {index + 1}. {title}
                </h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Applicant FAQ */}
        <section
          id="careers-faq"
          className={`${styles.band} ${styles.bandAlt}`}
          aria-labelledby="careers-faq-heading"
        >
          <div className="shell">
            <div className={styles.bandHead}>
              <div>
                <span className={styles.kicker}>FAQ</span>
                <h2 id="careers-faq-heading">Questions candidates ask.</h2>
              </div>
              <p>
                Straight answers about eligibility, schedules, pay, privacy, and
                onboarding into ACES Workplace.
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
