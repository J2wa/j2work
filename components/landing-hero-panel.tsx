"use client";

import { useState } from "react";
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
    kind: "skill",
    id: "sea",
    tier: "calibrated",
    status: "CALIBRATED",
    name: "SEA & Taglish",
  },
  {
    kind: "skill",
    id: "code",
    tier: "senior_adjudicator",
    status: "SENIOR",
    name: "Code Evaluation",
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
    id: "annotation",
    tier: "calibrated",
    status: "CALIBRATED",
    name: "Rubric Annotation",
  },
  {
    kind: "domain",
    id: "vlm",
    tier: "verified_specialist",
    status: "HIRING",
    name: "Multimodal VLM & Reasoning",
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

export function LandingHeroPanel({
  signedIn,
}: {
  tracks?: HeroTrackSummary[];
  signedIn: boolean;
}) {
  const [score, setScore] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);

  const verdict =
    score === null
      ? "Tap a score to try it."
      : score === 0
        ? "You rated the clips about equal."
        : `You prefer clip ${score < 0 ? "A" : "B"} (${Math.abs(score)} of 3).`;

  return (
    <>
      {/* Band 1: Radiant Royal Cobalt Hero + Interactive Speech Eval Card */}
      <section className={styles.hero} aria-label="ACES Careers overview">
        <div className={`shell ${styles.heroInner}`}>
          <div className={styles.heroLeft}>
            <span className={styles.eyebrow}>
              REMOTE: APAC &amp; GLOBAL · RATES IN PHP &amp; USD
            </span>
            <h1 className={styles.headline}>
              Your expertise is what{" "}
              <span className={styles.headlineGradient}>frontier AI</span> is
              missing.
            </h1>
            <p className={styles.lead}>
              Clinicians, attorneys, engineers, analysts and bilingual linguists:
              join remote evaluation pods that test and improve AI models.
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

            <div className={styles.verdictRow} role="status" aria-live="polite">
              <span>{verdict}</span>
              {score !== null ? (
                <Link
                  href={signedIn ? "/calibration?domain=speech_vla" : "/assessments"}
                  className={styles.verdictLink}
                >
                  Try full assessment
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: Full-Bleed Dual-Row Badge Marquee */}
      <section
        aria-label="Badges you can earn"
        className={`${styles.badgesBand}${paused ? ` ${styles.paused}` : ""}`}
      >
        <div className={`shell ${styles.badgesHead}`}>
          <h2>Badges you can earn</h2>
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
    </>
  );
}
