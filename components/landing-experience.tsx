"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import type { CalibrationDomain } from "@/lib/calibration-catalog";
import type { BadgeId } from "@/lib/verification-badges";
import {
  PARTNER_BENCH_OPTIONS,
  type PartnerBenchOption,
} from "@/lib/partner-inquiries";
import { VerificationBadge } from "./verification-badge";
import { LandingHeroPanel, type LandingMode } from "./landing-hero-panel";
import { LandingPartnerInquiry } from "./landing-partner-inquiry";
import styles from "@/app/landing-dark.module.css";

export type LandingTrackCardItem = {
  domain: CalibrationDomain;
  title: string;
  practiceCode: string;
  badgeId: BadgeId;
  needsProof: boolean;
  demandBadge: string;
  shortDesc: string;
};

const PROCESS_STEPS = [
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

const WHY_ITEMS = [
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

const EXPERT_FAQS = [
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

const DEPLOYABLE_BENCHES: Array<{
  code: string;
  title: string;
  badgeId: BadgeId;
  kind: "domain" | "skill";
  gateLabel: string;
  gateTone: "amber" | "emerald";
  description: string;
  selectDomain: string;
}> = [
  {
    code: "MED-2026",
    title: "Medical & Clinical AI Pods",
    badgeId: "medical",
    kind: "domain",
    gateLabel: "Manual License Proof",
    gateTone: "amber",
    description:
      "MD, DO, RN, RPh & clinical reviewers for EHR safety auditing, contraindication detection, RLHF preference ranking, and citation provenance.",
    selectDomain: "Medical & Clinical",
  },
  {
    code: "LEG-2026",
    title: "Legal & Compliance AI Pods",
    badgeId: "legal",
    kind: "domain",
    gateLabel: "Manual Bar Proof",
    gateTone: "amber",
    description:
      "Bar-admitted attorneys & compliance specialists for fabricated authority checks, contract redlines, indemnity swaps, and privacy frameworks.",
    selectDomain: "Legal & Compliance",
  },
  {
    code: "VLM-2026",
    title: "Multimodal & VLM Reasoning",
    badgeId: "vlm",
    kind: "domain",
    gateLabel: "Calibrated Track",
    gateTone: "emerald",
    description:
      "Evaluators diagnosing chart legend swaps, OCR table sign extraction vs. arithmetic failures, and desktop GUI agent trajectories.",
    selectDomain: "Multimodal VLM",
  },
  {
    code: "SPEECH-2026",
    title: "Speech, Audio & SEA Linguistics",
    badgeId: "sea",
    kind: "skill",
    gateLabel: "Voice Verified",
    gateTone: "emerald",
    description:
      "Regional English, Tagalog/Taglish, and APAC linguists for MOS speech scoring, conversational data capture, and rubric QA.",
    selectDomain: "SEA Speech & Audio",
  },
];

const SAMPLE_PASSPORTS = [
  {
    passportId: "ACES-AI-2027-8F4K",
    status: "Verified",
    initials: "E. R., MD",
    earnedTitle: "Senior Clinical Adjudicator",
    badgeId: "medical" as BadgeId,
    kind: "domain" as const,
    chips: ["MED-2026 · 96%", "IAA 0.93"],
  },
  {
    passportId: "ACES-AI-2027-3M9R",
    status: "Verified",
    initials: "M. V., JD",
    earnedTitle: "Verified Legal AI Specialist",
    badgeId: "legal" as BadgeId,
    kind: "domain" as const,
    chips: ["LEG-2026 · 94%", "IAA 0.91"],
  },
  {
    passportId: "ACES-AI-2027-6V2N",
    status: "Calibrated",
    initials: "S. T.",
    earnedTitle: "Calibrated Multimodal VLM Expert",
    badgeId: "vlm" as BadgeId,
    kind: "domain" as const,
    chips: ["VLM-2026 · 92%", "IAA 0.90"],
  },
];

const ENTERPRISE_STEPS = [
  {
    code: "01 · SCOPE",
    title: "Define domain & rubric",
    description: "Share task taxonomy, target volume, shift overlap, and SLA.",
  },
  {
    code: "02 · VET & VERIFY",
    title: "Manual credential gate",
    description:
      "Photos and domain proofs manually audited inside the AES-256 vault.",
  },
  {
    code: "03 · CALIBRATE",
    title: "80%+ exam & pilot QA",
    description:
      "Select pod members by verified AI Passport standing and IAA.",
  },
  {
    code: "04 · LAUNCH",
    title: "ACES Workzone delivery",
    description:
      "NDA-gated pod executes with continuous QA audits and reporting.",
  },
];

const ENTERPRISE_PILLARS = [
  {
    title: "Zero proxy farms",
    description:
      "Every contributor completes headshot and credential checks reviewed directly by an ACES operator.",
  },
  {
    title: "Encrypted proof vault",
    description:
      "Raw license IDs and supporting proof files stay locked in AES-256-GCM storage—never shared downstream.",
  },
  {
    title: "Continuous QA & IAA",
    description:
      "Pilot calibration tracks inter-annotator agreement before full pod ramp and throughout production delivery.",
  },
];

const PARTNER_FAQS = [
  {
    q: "How does ACES vet domain specialists before they touch our data?",
    a: "Every specialist uploads a profile photo stored in our encrypted vault. High-stakes Medical and Legal pods require manual operator review of supporting credentials (redacted license/PRC/Bar ID, hospital or firm badge, or registry proof) followed by an 80%+ calibration exam.",
  },
  {
    q: "What do we see in a client-blind AI Verification Passport?",
    a: "Under NDA, partners receive verified standing, earned titles, anonymized initials, calibration scores, and inter-annotator agreement bands—never raw government IDs, personal addresses, or prior client names.",
  },
  {
    q: "How quickly can a pilot pod launch?",
    a: "Calibrated tracks such as Multimodal VLM and Speech/Audio can assemble a pilot pod in as little as 48 hours. Custom Medical or Legal cohorts with jurisdiction-specific licensing typically scope within 5–10 business days.",
  },
  {
    q: "Can we bring our own evaluation rubrics and golden sets?",
    a: "Yes. ACES Workzone supports custom task taxonomies, 7-point preference scales, multi-stage adjudication, and golden-item calibration runs tailored to your model release criteria.",
  },
  {
    q: "What regional and shift coverage is available?",
    a: "Our core verified bench spans APAC, the Philippines (including Manila overnight shifts aligned with US core hours), and global remote domain specialists under unified NDA and IP assignment terms.",
  },
];

const PARTNER_HASHES = new Set([
  "#partner-benches",
  "#partner-passports",
  "#partner-launch",
  "#partner-inquiry",
  "#partner-faq",
]);

const EXPERT_HASHES = new Set([
  "#calibration-tracks",
  "#open-roles",
  "#how-to-apply",
  "#why-human-expertise",
  "#careers-faq",
  "#specialist-pool",
]);

export function LandingExperience({
  initialMode,
  signedIn,
  calibrationTracks,
  openRolesSlot,
  adminToolsSlot,
}: {
  initialMode: LandingMode;
  signedIn: boolean;
  calibrationTracks: LandingTrackCardItem[];
  openRolesSlot: ReactNode;
  adminToolsSlot?: ReactNode;
}) {
  const [mode, setMode] = useState<LandingMode>(initialMode);
  const [selectedDomains, setSelectedDomains] = useState<PartnerBenchOption[]>([
    "Medical & Clinical",
  ]);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const handleToggleDomain = useCallback((option: PartnerBenchOption) => {
    setSelectedDomains((prev) =>
      prev.includes(option)
        ? prev.filter((item) => item !== option)
        : [...prev, option],
    );
  }, []);

  const handleModeChange = useCallback((nextMode: LandingMode) => {
    setMode(nextMode);
    if (typeof window === "undefined") return;
    const url = nextMode === "partners" ? "/?mode=partners" : "/";
    window.history.replaceState(null, "", url);
  }, []);

  const handleRequestBench = useCallback(
    (benchLabel: string) => {
      if ((PARTNER_BENCH_OPTIONS as readonly string[]).includes(benchLabel)) {
        const option = benchLabel as PartnerBenchOption;
        setSelectedDomains((prev) =>
          prev.includes(option) ? prev : [...prev, option],
        );
      }
      setSubmittedRef(null);
      if (mode !== "partners") {
        setMode("partners");
        if (typeof window !== "undefined") {
          window.history.replaceState(null, "", "/?mode=partners#partner-inquiry");
        }
      }
      window.setTimeout(() => {
        document
          .getElementById("partner-inquiry")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 40);
    },
    [mode],
  );

  useEffect(() => {
    function syncFromHash() {
      const hash = window.location.hash;
      if (PARTNER_HASHES.has(hash)) {
        setMode("partners");
        window.setTimeout(() => {
          document.getElementById(hash.slice(1))?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 40);
      } else if (EXPERT_HASHES.has(hash)) {
        setMode("experts");
        window.setTimeout(() => {
          document.getElementById(hash.slice(1))?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 40);
      }
    }

    function onSetMode(event: Event) {
      const detail = (event as CustomEvent<LandingMode>).detail;
      if (detail === "experts" || detail === "partners") {
        handleModeChange(detail);
      }
    }

    function onPopState() {
      const params = new URLSearchParams(window.location.search);
      setMode(params.get("mode") === "partners" ? "partners" : "experts");
      syncFromHash();
    }

    syncFromHash();
    window.addEventListener("aces:set-landing-mode", onSetMode);
    window.addEventListener("hashchange", syncFromHash);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("aces:set-landing-mode", onSetMode);
      window.removeEventListener("hashchange", syncFromHash);
      window.removeEventListener("popstate", onPopState);
    };
  }, [handleModeChange]);

  return (
    <main id="main" className={styles.page}>
      <LandingHeroPanel
        signedIn={signedIn}
        mode={mode}
        onModeChange={handleModeChange}
        onRequestBench={handleRequestBench}
      />

      {mode === "experts" ? (
        <>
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
                    About 15 minutes each. Score 80% or higher to reach
                    Calibrated status.
                  </p>
                </div>
                <Link href="/assessments" className={styles.outlineBtn}>
                  View all details
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>

              <div className={styles.tracksGrid}>
                {calibrationTracks.map((track) => {
                  const href = signedIn
                    ? `/calibration?domain=${track.domain}`
                    : `/signup?next=${encodeURIComponent(`/calibration?domain=${track.domain}`)}`;
                  return (
                    <article key={track.domain} className={styles.trackCard}>
                      <div className={styles.trackTop}>
                        <div className={styles.trackIdentity}>
                          <VerificationBadge
                            variant="token"
                            kind="domain"
                            id={track.badgeId}
                            tier="verified_specialist"
                            size={38}
                          />
                          <span className={styles.trackCode}>
                            {track.practiceCode}
                          </span>
                        </div>
                        <span className={styles.demandPill}>
                          {track.demandBadge}
                        </span>
                      </div>
                      <h3>{track.title}</h3>
                      <p>{track.shortDesc}</p>
                      <Link
                        href={href}
                        className={
                          track.needsProof
                            ? styles.gateProof
                            : styles.gateInstant
                        }
                      >
                        <span>
                          {track.needsProof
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
          <section className={styles.rolesBand} aria-labelledby="open-roles">
            <div className="shell">
              {openRolesSlot}
              {adminToolsSlot}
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
                  href={signedIn ? "/careers/profile" : "/signup"}
                  className={styles.outlineBtn}
                >
                  {signedIn ? "My profile" : "Create profile"}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>

              <ol className={styles.stepsGrid}>
                {PROCESS_STEPS.map((step, idx) => (
                  <li
                    key={step.code}
                    className={`${styles.stepCard}${idx === PROCESS_STEPS.length - 1 ? ` ${styles.stepCardAccent}` : ""}`}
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
                {WHY_ITEMS.map((item) => (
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
                {EXPERT_FAQS.map(({ q, a }) => (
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
                href={signedIn ? "/careers/expertise" : "/talent-pool"}
                className={styles.joinBtn}
              >
                Join the talent pool
              </Link>
            </div>
          </section>
        </>
      ) : (
        <>
          {/* Mode 2.1: Deployable Expert Benches */}
          <section
            id="partner-benches"
            className={styles.tracksBand}
            aria-labelledby="partner-benches-heading"
          >
            <div className="shell">
              <div className={styles.sectionHead}>
                <div>
                  <h2 id="partner-benches-heading">
                    Deployable expert benches
                  </h2>
                  <p className={styles.sectionLead}>
                    Every specialist completes identity checks, calibration
                    rubrics, and NDA clearance inside ACES before touching
                    client tasks.
                  </p>
                </div>
                <a href="#partner-inquiry" className={styles.outlineBtn}>
                  Request a pod
                  <ArrowRight size={15} aria-hidden="true" />
                </a>
              </div>

              <div className={styles.partnerBenchGrid}>
                {DEPLOYABLE_BENCHES.map((bench) => (
                  <article key={bench.code} className={styles.partnerBenchCard}>
                    <div className={styles.trackTop}>
                      <div className={styles.trackIdentity}>
                        <VerificationBadge
                          variant="token"
                          kind={bench.kind}
                          id={bench.badgeId}
                          tier="verified_specialist"
                          size={40}
                        />
                        <span className={styles.trackCode}>{bench.code}</span>
                      </div>
                      <span
                        className={
                          bench.gateTone === "amber"
                            ? styles.partnerGateAmber
                            : styles.partnerGateEmerald
                        }
                      >
                        {bench.gateLabel}
                      </span>
                    </div>
                    <h3>{bench.title}</h3>
                    <p>{bench.description}</p>
                    <button
                      type="button"
                      className={styles.benchRequestBtn}
                      onClick={() => handleRequestBench(bench.selectDomain)}
                    >
                      <span>Request this bench</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </article>
                ))}
              </div>
            </div>
          </section>

          {/* Mode 2.2: Client-Blind AI Verification Passports Sample Roster */}
          <section
            id="partner-passports"
            className={styles.rolesBand}
            aria-labelledby="partner-passports-heading"
          >
            <div className="shell">
              <div className={styles.sectionHead}>
                <div>
                  <h2 id="partner-passports-heading">
                    Client-blind AI Verification Passports
                  </h2>
                  <p className={styles.sectionLead}>
                    Review verified specialist standing before kickoff — zero
                    raw license IDs or prior client names exposed.
                  </p>
                </div>
                <span className={styles.sampleRosterPill}>
                  <ShieldCheck size={14} aria-hidden="true" />
                  Sample Roster
                </span>
              </div>

              <div className={styles.passportSampleGrid}>
                {SAMPLE_PASSPORTS.map((entry) => (
                  <article
                    key={entry.passportId}
                    className={styles.passportSampleCard}
                  >
                    <div className={styles.passportSampleTop}>
                      <span className={styles.passportSampleId}>
                        {entry.passportId}
                      </span>
                      <span className={styles.passportStatusPill}>
                        {entry.status}
                      </span>
                    </div>
                    <div className={styles.passportIdentityRow}>
                      <VerificationBadge
                        variant="token"
                        kind={entry.kind}
                        id={entry.badgeId}
                        tier="verified_specialist"
                        size={38}
                      />
                      <div>
                        <h3>{entry.initials}</h3>
                        <p className={styles.passportTitle}>
                          {entry.earnedTitle}
                        </p>
                      </div>
                    </div>
                    <div className={styles.passportChipRow}>
                      {entry.chips.map((chip) => (
                        <span key={chip} className={styles.passportMetricChip}>
                          {chip}
                        </span>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

          {/* Mode 2.3: 4-Step Enterprise Launch + Trust Bento */}
          <section
            id="partner-launch"
            className={styles.processBand}
            aria-labelledby="partner-launch-heading"
          >
            <div className={`shell ${styles.processInner}`}>
              <div className={styles.sectionHead}>
                <h2 id="partner-launch-heading">
                  From scope to live evaluation pod
                </h2>
                <a href="#partner-inquiry" className={styles.outlineBtn}>
                  Start scoping
                  <ArrowRight size={15} aria-hidden="true" />
                </a>
              </div>

              <ol className={styles.stepsGrid}>
                {ENTERPRISE_STEPS.map((step, idx) => (
                  <li
                    key={step.code}
                    className={`${styles.stepCard}${idx === ENTERPRISE_STEPS.length - 1 ? ` ${styles.stepCardEmerald}` : ""}`}
                  >
                    <span className={styles.stepCode}>{step.code}</span>
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </li>
                ))}
              </ol>

              <div
                className={styles.whyBanner}
                aria-label="Enterprise quality and security pillars"
              >
                {ENTERPRISE_PILLARS.map((item) => (
                  <div key={item.title}>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Mode 2.4: Built-in Partner Pod Request Form */}
          <section
            id="partner-inquiry"
            className={styles.inquiryBand}
            aria-labelledby="partner-inquiry-heading"
          >
            <div className="shell">
              <div className={styles.sectionHead}>
                <div>
                  <h2 id="partner-inquiry-heading">Request a verified pod</h2>
                  <p className={styles.sectionLead}>
                    Tell us which expert benches and pod size you need. We will
                    reply with anonymized availability and calibration options.
                  </p>
                </div>
              </div>
              <LandingPartnerInquiry
                domains={selectedDomains}
                onToggleDomain={handleToggleDomain}
                submittedRef={submittedRef}
                onSubmittedRefChange={setSubmittedRef}
              />
            </div>
          </section>

          {/* Mode 2.5: Partner FAQ */}
          <section
            id="partner-faq"
            className={styles.faqBand}
            aria-labelledby="partner-faq-heading"
          >
            <div className={`shell ${styles.faqLayout}`}>
              <div className={styles.faqHeading}>
                <h2 id="partner-faq-heading">Partner FAQ</h2>
                <p>
                  Key details on credential auditing, client-blind passports,
                  pilot timelines, and NDA delivery.
                </p>
              </div>
              <div className={styles.faqList}>
                {PARTNER_FAQS.map(({ q, a }) => (
                  <details className={styles.faqItem} key={q}>
                    <summary>{q}</summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          {/* Mode 2.6: Enterprise CTA Band */}
          <section
            className={styles.joinBand}
            aria-labelledby="partner-cta-heading"
          >
            <div className={`shell ${styles.joinInner}`}>
              <div>
                <h2 id="partner-cta-heading">
                  Ready to assemble a verified evaluation pod?
                </h2>
                <p>
                  Scope a pilot pod directly or coordinate enterprise billing
                  and security review through ACES Business.
                </p>
              </div>
              <div className={styles.joinActions}>
                <a href="#partner-inquiry" className={styles.joinBtn}>
                  Request a verified pod
                </a>
                <a
                  href="https://business.acesintelligence.xyz"
                  className={styles.joinBtnGhost}
                >
                  Visit ACES Business
                </a>
              </div>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
