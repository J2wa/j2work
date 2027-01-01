"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, Search } from "lucide-react";
import type { CalibrationDomain } from "@/lib/calibration-catalog";
import { isDomainProofRequired } from "@/lib/assessment-gates";
import {
  mapCalibrationDomainToBadgeId,
  type BadgeId,
  type BadgeKind,
  type BadgeTier,
} from "@/lib/verification-badges";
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

const DOMAIN_META: Record<
  CalibrationDomain,
  {
    creds: string;
    tier: BadgeTier;
    demandLabel: string;
    demandClass: "demandHigh" | "demandHiring" | "demandOpen";
    gateLabel: string;
    filterKeyword: string;
  }
> = {
  medical_clinical: {
    creds: "PRC MDs, RNs, PTs & RPhs",
    tier: "verified_specialist",
    demandLabel: "HIGH",
    demandClass: "demandHigh",
    gateLabel: "24–48h PROOF",
    filterKeyword: "medical",
  },
  legal_compliance: {
    creds: "Bar-admitted attorneys & legal analysts",
    tier: "senior_adjudicator",
    demandLabel: "HIGH",
    demandClass: "demandHigh",
    gateLabel: "24–48h PROOF",
    filterKeyword: "legal",
  },
  vlm_multimodal: {
    creds: "Multimodal QA leads, CPAs & analysts",
    tier: "calibrated",
    demandLabel: "HIRING",
    demandClass: "demandHiring",
    gateLabel: "INSTANT",
    filterKeyword: "multimodal",
  },
  speech_vla: {
    creds: "Linguists, native Taglish speakers & VLA annotators",
    tier: "calibrated",
    demandLabel: "OPEN",
    demandClass: "demandOpen",
    gateLabel: "MIC CHECK",
    filterKeyword: "speech",
  },
};

const QUICK_SEARCHES = [
  "Physician",
  "Attorney",
  "Multimodal",
  "Taglish",
  "Quality",
];

interface MarqueeBadgeItem {
  kind: BadgeKind;
  id: BadgeId;
  tier: BadgeTier;
  label: string;
  sub: string;
}

const DOMAIN_MARQUEE: MarqueeBadgeItem[] = [
  {
    kind: "domain",
    id: "medical",
    tier: "verified_specialist",
    label: "Medical & Clinical",
    sub: "MED-2026",
  },
  {
    kind: "domain",
    id: "legal",
    tier: "senior_adjudicator",
    label: "Legal & Compliance",
    sub: "LEG-2026",
  },
  {
    kind: "domain",
    id: "vlm",
    tier: "calibrated",
    label: "Multimodal QA",
    sub: "VLM-2026",
  },
  {
    kind: "domain",
    id: "speech_vla",
    tier: "calibrated",
    label: "Speech & VLA",
    sub: "VLA-2026",
  },
  {
    kind: "domain",
    id: "finance",
    tier: "verified_specialist",
    label: "Finance & CPA",
    sub: "VERIFIED",
  },
  {
    kind: "domain",
    id: "swe",
    tier: "senior_adjudicator",
    label: "Software & Agents",
    sub: "SENIOR",
  },
];

const SKILL_MARQUEE: MarqueeBadgeItem[] = [
  {
    kind: "skill",
    id: "rlhf",
    tier: "verified_specialist",
    label: "RLHF Adjudication",
    sub: "VERIFIED",
  },
  {
    kind: "skill",
    id: "code",
    tier: "senior_adjudicator",
    label: "Code Evaluation",
    sub: "SENIOR",
  },
  {
    kind: "skill",
    id: "sea",
    tier: "calibrated",
    label: "SEA & Taglish",
    sub: "CALIBRATED",
  },
  {
    kind: "skill",
    id: "annotation",
    tier: "calibrated",
    label: "Rubric Annotation",
    sub: "CALIBRATED",
  },
  {
    kind: "skill",
    id: "qa",
    tier: "verified_specialist",
    label: "Quality Audits",
    sub: "VERIFIED",
  },
  {
    kind: "skill",
    id: "prompt",
    tier: "verified_specialist",
    label: "Prompt Writing",
    sub: "VERIFIED",
  },
];

function dispatchFilterAndScroll(query: string) {
  window.dispatchEvent(
    new CustomEvent("aces:filter-roles", {
      detail: { query, audience: "roles" },
    }),
  );
  const el = document.getElementById("open-roles");
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

export function LandingHeroPanel({
  tracks,
  signedIn,
}: {
  tracks: HeroTrackSummary[];
  signedIn: boolean;
}) {
  const [query, setQuery] = useState("");
  const [activeDomain, setActiveDomain] = useState<CalibrationDomain>(
    tracks[0]?.domain ?? "medical_clinical",
  );
  const [userSelected, setUserSelected] = useState(false);
  const [panelHovered, setPanelHovered] = useState(false);

  useEffect(() => {
    if (userSelected || panelHovered || tracks.length < 2) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setActiveDomain((prev) => {
        const idx = tracks.findIndex((t) => t.domain === prev);
        const nextIdx = (idx + 1) % tracks.length;
        return tracks[nextIdx].domain;
      });
    }, 6500);
    return () => window.clearInterval(id);
  }, [userSelected, panelHovered, tracks]);

  const activeTrack =
    tracks.find((t) => t.domain === activeDomain) ?? tracks[0];
  const activeMeta = activeTrack ? DOMAIN_META[activeTrack.domain] : null;
  const proofRequired = activeTrack
    ? isDomainProofRequired(activeTrack.domain)
    : false;

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    dispatchFilterAndScroll(query.trim());
  }

  function handleQuickChip(keyword: string) {
    setQuery(keyword);
    dispatchFilterAndScroll(keyword);
  }

  function handleMatrixSelect(domain: CalibrationDomain) {
    setUserSelected(true);
    setActiveDomain(domain);
  }

  return (
    <section className={styles.hero} aria-labelledby="careers-title">
      <div className={`shell ${styles.heroGrid}`}>
        {/* Left: High-demand human expertise copy + integrated role search */}
        <div className={styles.heroLeft}>
          <span className={styles.kicker}>
            High Demand // Human-Led AI Training
          </span>
          <h1 id="careers-title" className={styles.headline}>
            Human expertise is in high demand to train frontier AI.
          </h1>
          <p className={styles.lead}>
            Frontier models have outgrown scraped internet data. ACES connects
            vetted clinicians, attorneys, engineers, analysts, and bilingual
            linguists with remote evaluation pods — published PHP and USD hourly
            rates, encrypted credential review.
          </p>

          <form
            role="search"
            aria-label="Search open AI training roles"
            className={styles.searchForm}
            onSubmit={handleSearchSubmit}
          >
            <div className={styles.searchField}>
              <Search
                size={18}
                className={styles.searchIcon}
                aria-hidden="true"
              />
              <label htmlFor="hero-role-search" className="sr-only">
                Search open roles
              </label>
              <input
                id="hero-role-search"
                type="search"
                className={styles.searchInput}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search roles — Physician, Attorney, Multimodal QA, Taglish…"
              />
            </div>
            <button type="submit" className={styles.searchBtn}>
              Search roles
            </button>
          </form>

          <div className={styles.quickChips}>
            <span className={styles.quickLabel}>Popular:</span>
            {QUICK_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                className={styles.quickChip}
                onClick={() => handleQuickChip(term)}
              >
                {term}
              </button>
            ))}
          </div>

          <div className={styles.heroActions}>
            <a href="#open-roles" className={styles.heroLinkPrimary}>
              Browse open roles
              <ArrowDown size={15} aria-hidden="true" />
            </a>
            <Link
              href={signedIn ? "/careers/expertise" : "/talent-pool"}
              className={styles.heroLinkGhost}
            >
              Join the talent pool
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.specStrip}>
            <span>[REMOTE: APAC &amp; GLOBAL]</span>
            <span>[RATES: PHP &amp; USD]</span>
            <span>[VAULT: AES-256-GCM]</span>
          </div>
        </div>

        {/* Right: Kinetic Moving Badges Hero Panel */}
        <div
          className={styles.panel}
          onMouseEnter={() => setPanelHovered(true)}
          onMouseLeave={() => setPanelHovered(false)}
          aria-label="Live verification credentials and practice demand matrix"
        >
          <div className={styles.panelTop}>
            <span className={styles.panelLabel}>
              Live Verification Credentials
            </span>
            <span className={styles.panelCount}>
              {tracks.length} domain tracks · V3 sculpted
            </span>
          </div>

          {activeTrack && activeMeta ? (
            <div className={styles.spotlight}>
              <div className={styles.spotlightMedallion}>
                <div key={activeTrack.domain} className={styles.spotlightSwap}>
                  <VerificationBadge
                    kind="domain"
                    id={mapCalibrationDomainToBadgeId(activeTrack.domain)}
                    tier={activeMeta.tier}
                    variant="hero"
                    size={122}
                  />
                </div>
              </div>
              <div className={styles.spotlightMeta}>
                <div className={styles.spotlightBadges}>
                  <span className={styles.codePill}>
                    {activeTrack.practiceCode}
                  </span>
                  <span
                    className={styles.gatePill}
                    data-gate={proofRequired ? "proof" : "skill"}
                  >
                    {activeMeta.gateLabel}
                  </span>
                </div>
                <h2 className={styles.spotlightTitle}>{activeTrack.title}</h2>
                <p className={styles.spotlightCreds}>
                  {activeMeta.creds} · ~{activeTrack.estimatedMinutes} min ·
                  Pass ≥ {activeTrack.passingScore}%
                </p>
                <div className={styles.spotlightActions}>
                  <button
                    type="button"
                    className={styles.spotFilterBtn}
                    onClick={() =>
                      dispatchFilterAndScroll(activeMeta.filterKeyword)
                    }
                  >
                    Filter roles
                    <ArrowDown size={13} aria-hidden="true" />
                  </button>
                  <Link
                    href={
                      signedIn
                        ? `/calibration?domain=${activeTrack.domain}`
                        : `/signup?next=${encodeURIComponent(`/calibration?domain=${activeTrack.domain}`)}`
                    }
                    className={styles.spotOpenLink}
                  >
                    Open track
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          ) : null}

          {/* Dual-Lane Counter-Scrolling Kinetic Badge Marquee */}
          <div className={styles.marqueeWrap} aria-label="Verification badges showcase">
            <div className={styles.marqueeLane}>
              <div className={styles.marqueeTrackLeft}>
                {[...DOMAIN_MARQUEE, ...DOMAIN_MARQUEE].map((item, idx) => (
                  <span
                    key={`d-${item.id}-${idx}`}
                    className={styles.badgeChip}
                    aria-hidden={idx >= DOMAIN_MARQUEE.length ? true : undefined}
                  >
                    <VerificationBadge
                      variant="token"
                      kind={item.kind}
                      id={item.id}
                      tier={item.tier}
                      size={36}
                      delayIndex={idx}
                    />
                    <span className={styles.badgeChipMeta}>
                      <span>{item.label}</span>
                      <span className={styles.badgeChipSub}>{item.sub}</span>
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div className={styles.marqueeLane}>
              <div className={styles.marqueeTrackRight}>
                {[...SKILL_MARQUEE, ...SKILL_MARQUEE].map((item, idx) => (
                  <span
                    key={`s-${item.id}-${idx}`}
                    className={styles.badgeChip}
                    aria-hidden={idx >= SKILL_MARQUEE.length ? true : undefined}
                  >
                    <VerificationBadge
                      variant="token"
                      kind={item.kind}
                      id={item.id}
                      tier={item.tier}
                      size={36}
                      delayIndex={idx}
                    />
                    <span className={styles.badgeChipMeta}>
                      <span>{item.label}</span>
                      <span className={styles.badgeChipSub}>{item.sub}</span>
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive 4-Row Practice Demand Matrix */}
          <div
            className={styles.matrix}
            role="tablist"
            aria-label="Select a calibration practice"
          >
            {tracks.map((track, idx) => {
              const meta = DOMAIN_META[track.domain];
              const active = track.domain === activeDomain;
              return (
                <button
                  key={track.domain}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleMatrixSelect(track.domain)}
                  className={`${styles.matrixRow} ${active ? styles.matrixRowActive : ""}`}
                >
                  <span className={styles.matrixLeft}>
                    <VerificationBadge
                      variant="token"
                      kind="domain"
                      id={mapCalibrationDomainToBadgeId(track.domain)}
                      tier={meta.tier}
                      size={32}
                      delayIndex={idx}
                    />
                    <span className={styles.matrixText}>
                      <span className={styles.matrixCode}>
                        {track.practiceCode}
                      </span>
                      <span className={styles.matrixTitle}>{track.title}</span>
                    </span>
                  </span>
                  <span className={styles.matrixRight}>
                    <span className={styles[meta.demandClass]}>
                      {meta.demandLabel}
                    </span>
                    <span className={styles.matrixGateText}>
                      {meta.gateLabel}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className={styles.panelFoot}>
            <span>Hover badges to pause motion · Click a track to inspect</span>
            <span>ACES Workzone Ready</span>
          </div>
        </div>
      </div>
    </section>
  );
}
