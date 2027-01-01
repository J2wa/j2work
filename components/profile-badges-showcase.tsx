"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import {
  QUALITY_TIER_LABELS,
  QUALITY_TIER_RANK,
  QUALITY_TIERS,
  type CalibrationDomain,
  type QualityTier,
} from "@/lib/calibration-catalog";
import {
  BADGE_TIERS,
  type BadgeFinish,
  type ResolvedBadge,
} from "@/lib/verification-badges";
import { VerificationBadge } from "./verification-badge";
import styles from "@/app/careers/profile/profile.module.css";

type FilterTab = "all" | "domain" | "skill";

export function ProfileBadgesShowcase({
  badges,
  earnedCount,
  qualityTier,
  primaryDomain,
}: {
  badges: ResolvedBadge[];
  earnedCount: number;
  qualityTier: QualityTier;
  primaryDomain: CalibrationDomain | null;
}) {
  const [tab, setTab] = useState<FilterTab>("all");
  const [finish, setFinish] = useState<BadgeFinish>("enamel");
  const [showAll, setShowAll] = useState(false);
  const [unlockTick, setUnlockTick] = useState(0);

  const defaultSelected = useMemo(() => {
    const earned = badges.find((b) => b.earned);
    if (earned) return earned;
    const primaryMatch = primaryDomain
      ? badges.find((b) => b.calibrationDomain === primaryDomain)
      : null;
    return primaryMatch ?? badges[0];
  }, [badges, primaryDomain]);

  const [selectedKey, setSelectedKey] = useState<string>(
    `${defaultSelected.kind}:${defaultSelected.id}`,
  );

  const visibleBadges = useMemo(() => {
    const byTab =
      tab === "all" ? badges : badges.filter((b) => b.kind === tab);
    if (showAll) return byTab;

    if (tab === "domain") {
      return byTab.filter((b) => b.earned || b.live || b.declared);
    }
    if (tab === "skill") {
      const priority = byTab.filter((b) => b.earned || b.live || b.declared);
      return priority.length >= 4 ? priority : byTab.slice(0, 6);
    }
    const earnedList = byTab.filter((b) => b.earned);
    const liveDomains = byTab.filter(
      (b) => !b.earned && b.kind === "domain" && b.live,
    );
    const skillHints = byTab
      .filter((b) => !b.earned && b.kind === "skill" && (b.declared || b.live))
      .slice(0, 4);
    const seen = new Set<string>();
    const combined: ResolvedBadge[] = [];
    for (const item of [...earnedList, ...liveDomains, ...skillHints]) {
      const k = `${item.kind}:${item.id}`;
      if (!seen.has(k)) {
        seen.add(k);
        combined.push(item);
      }
    }
    return combined;
  }, [badges, tab, showAll]);

  const selectedBadge = useMemo(() => {
    return (
      badges.find((b) => `${b.kind}:${b.id}` === selectedKey) ??
      visibleBadges[0] ??
      defaultSelected
    );
  }, [badges, selectedKey, visibleBadges, defaultSelected]);

  const currentRank = QUALITY_TIER_RANK[qualityTier];
  const selectedMeta = BADGE_TIERS[selectedBadge.tier];
  const ActionEl = selectedBadge.fullReload ? "a" : Link;

  return (
    <section
      id="verification-badges"
      className={styles.badgesPanel}
      aria-labelledby="verification-badges-heading"
    >
      <div className={styles.badgesHeader}>
        <div>
          <span className="eyebrow">Credentials &amp; Verification</span>
          <h2 id="verification-badges-heading">Verification badges</h2>
          <p className={styles.badgesSub}>
            <strong>{earnedCount}</strong> earned ·{" "}
            {badges.length - earnedCount} available to unlock through
            calibration exams, language reviews, and credential verification.
          </p>
        </div>

        <div className={styles.badgesControls}>
          <div className={styles.segmented} role="tablist" aria-label="Filter badges">
            {(
              [
                ["all", "All"],
                ["domain", "Domains"],
                ["skill", "Skills"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`${styles.segBtn} ${tab === key ? styles.segBtnActive : ""}`}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className={styles.segmented} role="group" aria-label="Badge finish">
            {(
              [
                ["enamel", "Enamel"],
                ["metal", "Tier-Metal"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={finish === key}
                className={`${styles.segBtn} ${finish === key ? styles.segBtnActive : ""}`}
                onClick={() => setFinish(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={styles.toggleAllBtn}
            aria-pressed={showAll}
            onClick={() => setShowAll((prev) => !prev)}
          >
            {showAll ? "Show featured" : `Show all ${badges.length}`}
          </button>
        </div>
      </div>

      {/* 4-Step Tier Progression Strip */}
      <ol className={styles.tierRail} aria-label="Quality tier progression">
        {QUALITY_TIERS.map((tierKey, idx) => {
          const rank = QUALITY_TIER_RANK[tierKey];
          const reached = rank <= currentRank;
          const active = rank === currentRank;
          return (
            <li
              key={tierKey}
              className={`${styles.tierStep} ${reached ? styles.tierReached : ""} ${active ? styles.tierCurrent : ""}`}
            >
              <span className={styles.tierDot} aria-hidden="true">
                {idx + 1}
              </span>
              <span className={styles.tierStepText}>
                <strong>{QUALITY_TIER_LABELS[tierKey]}</strong>
                <small>
                  {active
                    ? "Current tier"
                    : reached
                      ? "Completed"
                      : "Next milestone"}
                </small>
              </span>
            </li>
          );
        })}
      </ol>

      <div className={styles.badgesLayout}>
        <div className={styles.badgeGrid}>
          {visibleBadges.map((badge, idx) => {
            const key = `${badge.kind}:${badge.id}`;
            const isSelected = `${selectedBadge.kind}:${selectedBadge.id}` === key;
            return (
              <button
                key={key}
                type="button"
                className={`${styles.badgeTile} ${isSelected ? styles.badgeTileSelected : ""}`}
                aria-pressed={isSelected}
                onClick={() => {
                  setSelectedKey(key);
                  setUnlockTick(0);
                }}
              >
                {badge.live ? (
                  <span className={styles.liveChip}>LIVE</span>
                ) : badge.declared && !badge.earned ? (
                  <span className={styles.declaredChip}>Listed</span>
                ) : null}
                <VerificationBadge
                  kind={badge.kind}
                  id={badge.id}
                  tier={badge.tier}
                  variant="hero"
                  size={126}
                  finish={finish}
                  delayIndex={idx}
                />
                <span className={styles.badgeTileName}>{badge.name}</span>
                <span
                  className={`${styles.badgeTileStatus} ${badge.earned ? styles.badgeTileEarned : ""}`}
                >
                  {badge.earned ? BADGE_TIERS[badge.tier].shortLabel : "Locked"}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Badge Inspector Stage */}
        <aside className={styles.badgeStage} aria-live="polite">
          <div className={styles.badgeStagePlinth}>
            <VerificationBadge
              key={`${selectedBadge.kind}:${selectedBadge.id}:${unlockTick}`}
              kind={selectedBadge.kind}
              id={selectedBadge.id}
              tier={selectedBadge.tier}
              variant="hero"
              size={188}
              finish={finish}
              unlocking={unlockTick > 0}
            />
            {selectedBadge.earned ? (
              <button
                type="button"
                className={styles.replayBtn}
                onClick={() => setUnlockTick((n) => n + 1)}
              >
                <Sparkles size={14} aria-hidden="true" /> Replay unlock
              </button>
            ) : null}
          </div>

          <div className={styles.badgeStageBody}>
            <div className={styles.badgeStageTitleRow}>
              <h3>{selectedBadge.name}</h3>
              <span className={styles.codeChip}>{selectedBadge.code}</span>
            </div>
            <p className={styles.badgeStageDesc}>{selectedBadge.summary}</p>

            <div className={styles.badgeStageMeta}>
              <div>
                <strong>Status:</strong> {selectedMeta.label} ·{" "}
                {selectedMeta.validity}
              </div>
              <div>
                <strong>Evidence:</strong> {selectedBadge.proofLabel}
              </div>
              <div>
                <strong>Criteria:</strong>{" "}
                {selectedBadge.kind === "skill"
                  ? selectedMeta.skillCriteria
                  : selectedMeta.domainCriteria}
              </div>
              {selectedBadge.creds ? (
                <div>
                  <strong>Target profiles:</strong> {selectedBadge.creds}
                </div>
              ) : null}
            </div>

            <div className={styles.badgeLodPreview}>
              <VerificationBadge
                kind={selectedBadge.kind}
                id={selectedBadge.id}
                tier={selectedBadge.tier}
                variant="token"
                size={48}
                finish={finish}
              />
              <VerificationBadge
                kind={selectedBadge.kind}
                id={selectedBadge.id}
                tier={selectedBadge.tier}
                variant="pill"
                finish={finish}
              />
            </div>

            <ActionEl
              href={selectedBadge.actionHref}
              className={`button small ${selectedBadge.earned ? "secondary" : ""}`}
            >
              {selectedBadge.actionLabel}{" "}
              <ArrowRight size={14} aria-hidden="true" />
            </ActionEl>
          </div>
        </aside>
      </div>
    </section>
  );
}
