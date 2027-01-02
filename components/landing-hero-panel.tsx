"use client";

import { memo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Pause, Play } from "lucide-react";
import type { CalibrationDomain } from "@/lib/calibration-catalog";
import type { BadgeId, BadgeTier } from "@/lib/verification-badges";
import { VerificationBadge } from "./verification-badge";
import styles from "./landing-hero-panel.module.css";

export interface HeroTrackSummary {
  domain: CalibrationDomain;
  title: string;
  shortTitle: string;
  practiceCode: string;
  estimatedMinutes: number;
  passingScore: number;
  summary: string;
}

type MarqueeBadge = {
  kind: "domain" | "skill";
  id: BadgeId;
  tier: BadgeTier;
  status: string;
  name: string;
};

const ROW_ONE_BADGES: MarqueeBadge[] = [
  {
    kind: "domain",
    id: "medical",
    tier: "verified_specialist",
    status: "VERIFIED SPECIALIST",
    name: "Medical & Clinical",
  },
  {
    kind: "domain",
    id: "legal",
    tier: "verified_specialist",
    status: "VERIFIED SPECIALIST",
    name: "Legal & Compliance",
  },
  {
    kind: "domain",
    id: "swe",
    tier: "senior_adjudicator",
    status: "SENIOR",
    name: "Software & Agents",
  },
  {
    kind: "domain",
    id: "finance",
    tier: "verified_specialist",
    status: "VERIFIED",
    name: "Finance & CPA",
  },
  {
    kind: "domain",
    id: "vlm",
    tier: "verified_specialist",
    status: "HIRING",
    name: "Multimodal VLM & Reasoning",
  },
  {
    kind: "domain",
    id: "sciences",
    tier: "verified_specialist",
    status: "VERIFIED",
    name: "Life Sciences",
  },
  {
    kind: "domain",
    id: "math",
    tier: "senior_adjudicator",
    status: "SENIOR",
    name: "Mathematics & Logic",
  },
  {
    kind: "domain",
    id: "cyber",
    tier: "verified_specialist",
    status: "VERIFIED",
    name: "Cybersecurity",
  },
  {
    kind: "domain",
    id: "robotics",
    tier: "calibrated",
    status: "OPEN",
    name: "Robotics & Embodied AI",
  },
  {
    kind: "domain",
    id: "speech_vla",
    tier: "calibrated",
    status: "OPEN",
    name: "Speech & VLA",
  },
];

const ROW_TWO_BADGES: MarqueeBadge[] = [
  {
    kind: "skill",
    id: "rlhf",
    tier: "verified_specialist",
    status: "VERIFIED",
    name: "RLHF Adjudication",
  },
  {
    kind: "skill",
    id: "code",
    tier: "senior_adjudicator",
    status: "SENIOR",
    name: "Code Evaluation",
  },
  {
    kind: "skill",
    id: "sea",
    tier: "calibrated",
    status: "CALIBRATED",
    name: "SEA & Taglish",
  },
  {
    kind: "skill",
    id: "qa",
    tier: "verified_specialist",
    status: "VERIFIED",
    name: "Quality Audits",
  },
  {
    kind: "skill",
    id: "prompt",
    tier: "verified_specialist",
    status: "VERIFIED",
    name: "Prompt Writing",
  },
  {
    kind: "skill",
    id: "redteam",
    tier: "senior_adjudicator",
    status: "SENIOR",
    name: "Red-Team Safety",
  },
  {
    kind: "skill",
    id: "annotation",
    tier: "calibrated",
    status: "CALIBRATED",
    name: "Rubric Annotation",
  },
  {
    kind: "skill",
    id: "vision",
    tier: "calibrated",
    status: "CALIBRATED",
    name: "Vision Grounding",
  },
  {
    kind: "skill",
    id: "mos",
    tier: "calibrated",
    status: "CALIBRATED",
    name: "MOS Audio Scoring",
  },
  {
    kind: "skill",
    id: "transcription",
    tier: "verified_specialist",
    status: "VERIFIED",
    name: "Precision Transcription",
  },
];

const CLIP_A_BARS = [
  "M4 13v6",
  "M14 8v16",
  "M24 4v24",
  "M34 11v10",
  "M44 7v18",
  "M54 14v4",
  "M64 5v22",
  "M74 10v12",
  "M84 12v8",
  "M94 6v20",
  "M104 11v10",
  "M114 14v4",
];

const CLIP_B_BARS = [
  "M4 14v4",
  "M14 11v10",
  "M24 12v8",
  "M34 6v20",
  "M44 3v26",
  "M54 9v14",
  "M64 13v6",
  "M74 7v18",
  "M84 10v12",
  "M94 14v4",
  "M104 8v16",
  "M114 12v8",
];

const SCALE = [-3, -2, -1, 0, 1, 2, 3] as const;

export type LandingMode = "experts" | "partners";

type BenchKey = "medical" | "legal" | "vlm" | "speech";

type PartnerBenchPreview = {
  key: BenchKey;
  tabLabel: string;
  selectDomain: string;
  title: string;
  code: string;
  gate: string;
  gateTone: "amber" | "emerald" | "sky";
  description: string;
  stats: Array<{ k: string; v: string }>;
};

const PARTNER_BENCH_PREVIEWS: Record<BenchKey, PartnerBenchPreview> = {
  medical: {
    key: "medical",
    tabLabel: "Medical & Clinical",
    selectDomain: "Medical & Clinical",
    title: "Medical & Clinical AI Pod",
    code: "MED-2026 · EHR & Safety",
    gate: "Manual Proof + Exam",
    gateTone: "amber",
    description:
      "Licensed MD, DO, RN, RPh and clinical reviewers manually verified in the encrypted ACES vault prior to calibration.",
    stats: [
      { k: "Pass Bar", v: "≥ 80%" },
      { k: "Target IAA", v: "0.90+" },
      { k: "Delivery", v: "NDA Pod" },
    ],
  },
  legal: {
    key: "legal",
    tabLabel: "Legal & Compliance",
    selectDomain: "Legal & Compliance",
    title: "Legal & Compliance AI Pod",
    code: "LEG-2026 · Contracts & Privacy",
    gate: "Manual Proof + Exam",
    gateTone: "amber",
    description:
      "Bar-admitted attorneys and compliance specialists vetted for authority verification, redlines, and RA 10173 / GDPR reviews.",
    stats: [
      { k: "Pass Bar", v: "≥ 80%" },
      { k: "Target IAA", v: "0.90+" },
      { k: "Delivery", v: "NDA Pod" },
    ],
  },
  vlm: {
    key: "vlm",
    tabLabel: "Multimodal VLM",
    selectDomain: "Multimodal VLM",
    title: "Multimodal VLM Reasoning Pod",
    code: "VLM-2026 · OCR, Charts & GUI",
    gate: "Instant Calibrated",
    gateTone: "emerald",
    description:
      "Technical analysts separating visual perception and OCR sign errors from downstream financial and agent-trajectory reasoning.",
    stats: [
      { k: "Pass Bar", v: "≥ 80%" },
      { k: "Setup", v: "48h Pilot" },
      { k: "Delivery", v: "NDA Pod" },
    ],
  },
  speech: {
    key: "speech",
    tabLabel: "SEA Speech & Audio",
    selectDomain: "SEA Speech & Audio",
    title: "SEA Speech & Linguistics Pod",
    code: "SPEECH-2026 · Voice & Eval",
    gate: "Voice Verified",
    gateTone: "sky",
    description:
      "Bilingual and regional English evaluators for 7-point MOS speech comparisons, dialogue capture, and guideline QA.",
    stats: [
      { k: "Scale", v: "-3 to +3" },
      { k: "Coverage", v: "APAC / PH" },
      { k: "Delivery", v: "NDA Pod" },
    ],
  },
};

const BENCH_KEYS: BenchKey[] = ["medical", "legal", "vlm", "speech"];

const BadgeMarquee = memo(function BadgeMarquee({
  heading,
}: {
  heading: string;
}) {
  const [paused, setPaused] = useState(false);

  return (
    <section
      aria-label={heading}
      className={`${styles.badgesBand}${paused ? ` ${styles.paused}` : ""}`}
    >
      <div className={`shell ${styles.badgesHead}`}>
        <h2>{heading}</h2>
        <button
          type="button"
          className={styles.motionBtn}
          aria-pressed={paused}
          onClick={() => setPaused((prev) => !prev)}
        >
          {paused ? (
            <>
              <Play size={14} aria-hidden="true" />
              Play motion
            </>
          ) : (
            <>
              <Pause size={14} aria-hidden="true" />
              Pause motion
            </>
          )}
        </button>
      </div>

      <div className={styles.mq}>
        <div className={styles.marqueeTrack}>
          {[0, 1].map((dup) => (
            <div
              key={`r1-${dup}`}
              className={styles.marqueeSet}
              aria-hidden={dup === 1 ? true : undefined}
            >
              {ROW_ONE_BADGES.map((badge, idx) => (
                <div
                  key={`${badge.id}-${dup}`}
                  className={styles.badgeCard}
                >
                  <VerificationBadge
                    variant="token"
                    animated={false}
                    kind={badge.kind}
                    id={badge.id}
                    tier={badge.tier}
                    size={44}
                    delayIndex={idx}
                  />
                  <div className={styles.badgeCardText}>
                    <span className={styles.badgeStatus}>{badge.status}</span>
                    <strong className={styles.badgeName}>{badge.name}</strong>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className={styles.mq}>
        <div className={`${styles.marqueeTrack} ${styles.marqueeTrackRev}`}>
          {[0, 1].map((dup) => (
            <div
              key={`r2-${dup}`}
              className={styles.marqueeSet}
              aria-hidden={dup === 1 ? true : undefined}
            >
              {ROW_TWO_BADGES.map((badge, idx) => (
                <div
                  key={`${badge.id}-${dup}`}
                  className={styles.badgeCard}
                >
                  <VerificationBadge
                    variant="token"
                    animated={false}
                    kind={badge.kind}
                    id={badge.id}
                    tier={badge.tier}
                    size={44}
                    delayIndex={idx + 2}
                  />
                  <div className={styles.badgeCardText}>
                    <span className={styles.badgeStatus}>{badge.status}</span>
                    <strong className={styles.badgeName}>{badge.name}</strong>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
});

export function LandingHeroPanel({
  signedIn,
  mode = "experts",
  onModeChange,
  onRequestBench,
}: {
  tracks?: HeroTrackSummary[];
  signedIn: boolean;
  mode?: LandingMode;
  onModeChange?: (next: LandingMode) => void;
  onRequestBench?: (benchLabel: string) => void;
}) {
  const [score, setScore] = useState<number | null>(null);
  const [activeBench, setActiveBench] = useState<BenchKey>("medical");

  const isPartners = mode === "partners";
  const currentPod = PARTNER_BENCH_PREVIEWS[activeBench];
  const marqueeHeading = isPartners
    ? "Verified credentials your pods come with"
    : "Badges you can earn";

  const verdict =
    score === null
      ? "Tap a score to try it."
      : score === 0
        ? "You rated the clips about equal."
        : `You prefer clip ${score < 0 ? "A" : "B"} (${Math.abs(score)} of 3).`;

  return (
    <>
      {/* Band 1: Radiant Royal Cobalt Hero + Mode Switcher + Interactive Card */}
      <section
        className={styles.hero}
        aria-label={
          isPartners
            ? "ACES Enterprise Partner Talent Pods overview"
            : "ACES Careers overview"
        }
      >
        <div className={`shell ${styles.heroShell}`}>
          {onModeChange ? (
            <div className={styles.modeBar}>
              <div
                className={styles.modeSwitcher}
                role="tablist"
                aria-label="Choose your ACES Careers path"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isPartners}
                  className={`${styles.modeBtn}${!isPartners ? ` ${styles.modeBtnActive}` : ""}`}
                  onClick={() => onModeChange("experts")}
                >
                  For AI Freelancers &amp; Domain Experts
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isPartners}
                  className={`${styles.modeBtn}${isPartners ? ` ${styles.modeBtnActive}` : ""}`}
                  onClick={() => onModeChange("partners")}
                >
                  For Partners &amp; Enterprises
                </button>
              </div>
            </div>
          ) : null}

          <div className={styles.heroInner}>
            {!isPartners ? (
              <>
                <div className={styles.heroLeft}>
                  <span className={styles.eyebrow}>
                    REMOTE: APAC &amp; GLOBAL · RATES IN PHP &amp; USD
                  </span>
                  <h1 className={styles.headline}>
                    Your expertise is what{" "}
                    <span className={styles.headlineGradient}>frontier AI</span>{" "}
                    is missing.
                  </h1>
                  <p className={styles.lead}>
                    Clinicians, attorneys, engineers, analysts and bilingual
                    linguists: join remote evaluation pods that test and
                    improve AI models.
                  </p>
                  <div className={styles.heroActions}>
                    <a href="#open-roles" className={styles.heroBtnPrimary}>
                      Browse open roles
                    </a>
                    <Link
                      href={signedIn ? "/careers/expertise" : "/talent-pool"}
                      className={styles.heroBtnGhost}
                    >
                      Join the talent pool
                    </Link>
                  </div>
                </div>

                <div
                  className={styles.sampleCard}
                  aria-label="Interactive sample speech evaluation task"
                >
                  <span className={styles.sampleEyebrow}>
                    SAMPLE TASK FORMAT · SPEECH EVALUATION
                  </span>
                  <h2 className={styles.sampleTitle}>
                    Which voice sounds more natural?
                  </h2>
                  <div className={styles.clipGrid}>
                    <div className={styles.clipBox}>
                      <span className={styles.clipLabel}>Clip A</span>
                      <svg
                        className={styles.wave}
                        aria-hidden="true"
                        viewBox="0 0 120 32"
                        stroke="#1552d6"
                        strokeWidth="4"
                        strokeLinecap="round"
                      >
                        {CLIP_A_BARS.map((d) => (
                          <path key={d} d={d} />
                        ))}
                      </svg>
                    </div>
                    <div className={styles.clipBox}>
                      <span className={styles.clipLabel}>Clip B</span>
                      <svg
                        className={`${styles.wave} ${styles.waveAlt}`}
                        aria-hidden="true"
                        viewBox="0 0 120 32"
                        strokeWidth="4"
                        strokeLinecap="round"
                      >
                        {CLIP_B_BARS.map((d) => (
                          <path key={d} d={d} />
                        ))}
                      </svg>
                    </div>
                  </div>

                  <div
                    className={styles.scaleRow}
                    role="group"
                    aria-label="Preference scale from minus 3 to plus 3"
                  >
                    {SCALE.map((n) => {
                      const active = score === n;
                      const label = n > 0 ? `+${n}` : String(n);
                      return (
                        <button
                          key={n}
                          type="button"
                          aria-pressed={active}
                          aria-label={`Score ${n}`}
                          className={`${styles.scaleBtn}${active ? ` ${styles.scaleBtnActive}` : ""}`}
                          onClick={() => setScore(n)}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className={styles.scaleLabels} aria-hidden="true">
                    <span>A much better</span>
                    <span>Same</span>
                    <span>B much better</span>
                  </div>

                  <div
                    className={styles.verdictRow}
                    role="status"
                    aria-live="polite"
                  >
                    <span>{verdict}</span>
                    {score !== null ? (
                      <Link
                        href={
                          signedIn
                            ? "/calibration?domain=speech_vla"
                            : "/assessments"
                        }
                        className={styles.verdictLink}
                      >
                        Try full assessment
                        <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                    ) : null}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className={styles.heroLeft}>
                  <span className={styles.eyebrowEmerald}>
                    FOR AI LABS, ENTERPRISES &amp; DATA PARTNERS
                  </span>
                  <h1 className={styles.headline}>
                    Deploy{" "}
                    <span className={styles.headlineGradient}>
                      credential-verified
                    </span>{" "}
                    human expertise into your AI training pods.
                  </h1>
                  <p className={styles.lead}>
                    Skip proxy farms and unvetted crowd vendors. Source domain
                    specialists cleared via encrypted proof review, calibrated
                    rubrics, and portable AI Verification Passports.
                  </p>
                  <div className={styles.heroActions}>
                    <a
                      href="#partner-inquiry"
                      className={styles.heroBtnPrimary}
                    >
                      Request a verified pod
                    </a>
                    <a
                      href="#partner-benches"
                      className={styles.heroBtnGhost}
                    >
                      Explore expert benches
                    </a>
                  </div>
                </div>

                <div
                  className={styles.sampleCard}
                  aria-label="Interactive verified pod bench preview"
                >
                  <div className={styles.podCardTop}>
                    <span className={styles.sampleEyebrow}>
                      LIVE BENCH PREVIEW
                    </span>
                    <span className={styles.ndaPill}>NDA-Gated</span>
                  </div>

                  <div
                    className={styles.podTabs}
                    role="tablist"
                    aria-label="Select expert bench"
                  >
                    {BENCH_KEYS.map((key) => {
                      const bench = PARTNER_BENCH_PREVIEWS[key];
                      const active = activeBench === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          className={`${styles.podTab}${active ? ` ${styles.podTabActive}` : ""}`}
                          onClick={() => setActiveBench(key)}
                        >
                          {bench.tabLabel}
                        </button>
                      );
                    })}
                  </div>

                  <div className={styles.podBody}>
                    <div className={styles.podBodyHead}>
                      <div>
                        <h2 className={styles.podTitle}>{currentPod.title}</h2>
                        <span className={styles.podCode}>
                          {currentPod.code}
                        </span>
                      </div>
                      <span
                        className={`${styles.gateChip} ${
                          currentPod.gateTone === "amber"
                            ? styles.gateAmber
                            : currentPod.gateTone === "emerald"
                              ? styles.gateEmerald
                              : styles.gateSky
                        }`}
                      >
                        {currentPod.gate}
                      </span>
                    </div>
                    <p className={styles.podDesc}>{currentPod.description}</p>
                    <div className={styles.podStats}>
                      {currentPod.stats.map((stat) => (
                        <div key={stat.k} className={styles.podStatCell}>
                          <span className={styles.podStatKey}>{stat.k}</span>
                          <strong className={styles.podStatVal}>
                            {stat.v}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className={styles.verdictRow}>
                    <span>Client-blind passports available on request</span>
                    {onRequestBench ? (
                      <button
                        type="button"
                        className={styles.podRequestLink}
                        onClick={() => onRequestBench(currentPod.selectDomain)}
                      >
                        Request this bench
                        <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Band 2: Full-Bleed Dual-Row Badge Marquee */}
      <BadgeMarquee heading={marqueeHeading} />
    </>
  );
}
