"use client";

import { useEffect, useId, useRef, type CSSProperties } from "react";
import {
  BADGE_TIERS,
  getBadgeDefinition,
  type BadgeFinish,
  type BadgeId,
  type BadgeKind,
  type BadgeTier,
} from "@/lib/verification-badges";
import {
  AcesMicroCrest,
  hexPoints,
  renderSculptedEmblem,
  wrapBadgeLines,
} from "./verification-emblems";
import styles from "./verification-badge.module.css";

type CssVars = CSSProperties & Record<`--${string}`, string>;

const OK_COLOR = "#0f9d6b";

function GradStops({ colors }: { colors: readonly string[] }) {
  const n = colors.length;
  return (
    <>
      {colors.map((c, i) => (
        <stop
          key={`${c}-${i}`}
          offset={`${n > 1 ? ((i / (n - 1)) * 100).toFixed(1) : "0.0"}%`}
          stopColor={c}
        />
      ))}
    </>
  );
}

function DiamondPips({
  count,
  cx,
  cy,
  fill,
  stroke,
  spacing = 10.5,
  r = 3.3,
}: {
  count: number;
  cx: number;
  cy: number;
  fill: string;
  stroke: string;
  spacing?: number;
  r?: number;
}) {
  if (!count) return null;
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const x = cx - ((count - 1) * spacing) / 2 + i * spacing;
        const pts = `${x.toFixed(1)},${(cy - r).toFixed(1)} ${(x + r).toFixed(1)},${cy.toFixed(1)} ${x.toFixed(1)},${(cy + r).toFixed(1)} ${(x - r).toFixed(1)},${cy.toFixed(1)}`;
        return (
          <polygon
            key={i}
            points={pts}
            fill={fill}
            stroke={stroke}
            strokeWidth={0.9}
          />
        );
      })}
    </>
  );
}

function Star4({
  cx,
  cy,
  s,
  color,
  delay,
  dur,
}: {
  cx: number;
  cy: number;
  s: number;
  color: string;
  delay: number;
  dur: number;
}) {
  const d = `M${cx} ${cy - s} Q${cx} ${cy} ${cx + s} ${cy} Q${cx} ${cy} ${cx} ${cy + s} Q${cx} ${cy} ${cx - s} ${cy} Q${cx} ${cy} ${cx} ${cy - s}Z`;
  return (
    <path
      className={styles.acesTwinkle}
      style={{ "--tw-delay": `${delay}s`, "--tw-dur": `${dur}s` } as CssVars}
      d={d}
      fill={color}
    />
  );
}

function StatusStamp({
  x,
  y,
  tier,
}: {
  x: number;
  y: number;
  tier: BadgeTier;
}) {
  if (tier === "locked") {
    return (
      <g className={styles.acesStamp} transform={`translate(${x},${y})`}>
        <circle r={13} fill="#1e293b" stroke="#64748b" strokeWidth={1.8} />
        <path
          d="M-4.2 0v-2.2a4.2 4.2 0 0 1 8.4 0V0 M-5.5 0h11v6.2h-11z"
          fill="none"
          stroke="#cbd5e1"
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    );
  }
  const ring = tier === "senior_adjudicator" ? "#f6d57a" : "#34d399";
  return (
    <g className={styles.acesStamp} transform={`translate(${x},${y})`}>
      <circle
        className={styles.acesPulse}
        r={13}
        fill="none"
        stroke={ring}
        strokeWidth={2}
      />
      <circle r={13} fill={OK_COLOR} stroke="#ffffff" strokeWidth={2.4} />
      <path
        d="M-5.2 0.2l3.4 3.5 7-7.2"
        fill="none"
        stroke="#ffffff"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

export interface VerificationBadgeProps {
  kind: BadgeKind;
  id: BadgeId;
  tier: BadgeTier;
  variant?: "hero" | "token" | "pill";
  size?: number;
  finish?: BadgeFinish;
  showCrest?: boolean;
  interactive?: boolean;
  animated?: boolean;
  unlocking?: boolean;
  delayIndex?: number;
  className?: string;
}

export function VerificationBadge({
  kind,
  id,
  tier,
  variant = "hero",
  size,
  finish = "enamel",
  showCrest = true,
  interactive,
  animated = true,
  unlocking = false,
  delayIndex = 0,
  className = "",
}: VerificationBadgeProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const wrapRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef(0);
  const pointerRef = useRef({ x: 0.5, y: 0.5 });

  const def = getBadgeDefinition(kind, id);
  const meta = BADGE_TIERS[tier];
  const isLocked = tier === "locked";
  const isInteractive = interactive ?? variant === "hero";
  const delaySec =
    kind === "skill"
      ? ((delayIndex % 8) * 0.48).toFixed(2)
      : ((delayIndex % 8) * 0.52 + 0.15).toFixed(2);
  const useEnamel = finish === "enamel" && !isLocked;
  const accentColor = useEnamel
    ? meta.isLightPlate
      ? def.enamelDark
      : def.enamel
    : meta.iconAccent;

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  if (variant === "pill") {
    const checkStroke = tier === "senior_adjudicator" ? "#0b1633" : "#ffffff";
    const fillCol = isLocked ? "#94a3b8" : meta.outerGrad[2];
    return (
      <span
        className={`${styles.pill} ${className}`.trim()}
        style={{
          background: meta.pillBg,
          color: meta.pillText,
          border: `1px solid ${meta.pillBorder}`,
        }}
        title={`${def.name} · ${meta.label}`}
      >
        <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true">
          {kind === "skill" ? (
            <polygon
              points="12,1 22,6.5 22,17.5 12,23 2,17.5 2,6.5"
              fill={fillCol}
              stroke={meta.rimColor}
              strokeWidth={1}
            />
          ) : (
            <circle
              cx={12}
              cy={12}
              r={10.5}
              fill={fillCol}
              stroke={meta.rimColor}
              strokeWidth={1}
            />
          )}
          {isLocked ? (
            <path
              d="M9 11V9.5a3 3 0 0 1 6 0V11 M8.5 11h7v5h-7z"
              fill="none"
              stroke="#ffffff"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <path
              d="M7.5 12l3 3 6-6"
              fill="none"
              stroke={checkStroke}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>
        <span>{def.name}</span>
        <span className={styles.pillTier}>· {meta.shortLabel}</span>
      </span>
    );
  }

  if (variant === "token") {
    const dim = size ?? 56;
    const gOuter = `${reactId}_to`;
    const gPlate = `${reactId}_tp`;
    const gEmb = `${reactId}_te`;
    const gShine = `${reactId}_ts`;
    const cTok = `${reactId}_ct`;
    const tokDelay = ((delayIndex % 8) * 0.65).toFixed(2);
    const embCtx = {
      pri: `url(#${gEmb})`,
      glass: meta.emblemGlass,
      acc: accentColor,
      rim: meta.emblemRim,
      hi: meta.emblemHi,
    };
    return (
      <span
        className={`${styles.tokenWrap}${animated ? "" : ` ${styles.tokenStatic}`} ${className}`.trim()}
        title={`${def.name} · ${meta.label}`}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 64 64"
          width={dim}
          height={dim}
          role="img"
          aria-label={`ACES ${meta.label} ${kind} badge: ${def.name}`}
          overflow="visible"
        >
          <defs>
            <linearGradient id={gOuter} x1="10%" y1="6%" x2="90%" y2="94%">
              <GradStops colors={meta.outerGrad} />
            </linearGradient>
            <linearGradient id={gPlate} x1="0%" y1="0%" x2="100%" y2="100%">
              <GradStops colors={meta.plateGrad} />
            </linearGradient>
            <linearGradient id={gEmb} x1="0%" y1="0%" x2="100%" y2="100%">
              <GradStops colors={meta.emblemGrad} />
            </linearGradient>
            {animated ? (
              <>
                <linearGradient id={gShine} x1="0%" y1="0%" x2="100%" y2="0%">
                  <GradStops colors={meta.shineStops} />
                </linearGradient>
                <clipPath id={cTok}>
                  {kind === "skill" ? (
                    <polygon points={hexPoints(27, 32, 32)} />
                  ) : (
                    <circle cx={32} cy={32} r={27} />
                  )}
                </clipPath>
              </>
            ) : null}
          </defs>
          {kind === "skill" ? (
            <>
              <polygon
                points={hexPoints(27, 32, 32)}
                fill={`url(#${gOuter})`}
                stroke={meta.rimColor}
                strokeWidth={0.9}
              />
              <polygon
                points={hexPoints(22, 32, 32)}
                fill={`url(#${gPlate})`}
                stroke={meta.rimColor}
                strokeOpacity={0.3}
                strokeWidth={0.7}
              />
            </>
          ) : (
            <>
              <circle
                cx={32}
                cy={32}
                r={27}
                fill={`url(#${gOuter})`}
                stroke={meta.rimColor}
                strokeWidth={0.9}
              />
              <circle
                cx={32}
                cy={32}
                r={21.5}
                fill={`url(#${gPlate})`}
                stroke={meta.rimColor}
                strokeOpacity={0.35}
                strokeWidth={0.7}
              />
            </>
          )}
          <g transform="translate(15.2,11.2) scale(0.70)">
            {renderSculptedEmblem(id, embCtx)}
          </g>
          <DiamondPips
            count={meta.pips}
            cx={32}
            cy={48.5}
            fill={meta.pipColor}
            stroke={meta.pipStroke}
            spacing={7.2}
            r={2.2}
          />
          {animated ? (
            <g clipPath={`url(#${cTok})`}>
              <rect
                className={styles.tokenShine}
                style={{ "--shine-delay": `${tokDelay}s` } as CssVars}
                x={18}
                y={-12}
                width={16}
                height={90}
                fill={`url(#${gShine})`}
              />
            </g>
          ) : null}
          {isLocked ? (
            <g transform="translate(50,14)">
              <circle r={7.5} fill="#1e293b" stroke="#64748b" strokeWidth={1.2} />
              <path
                d="M-2.2 0v-1.2a2.2 2.2 0 0 1 4.4 0V0 M-3 0h6v3.4h-6z"
                fill="none"
                stroke="#cbd5e1"
                strokeWidth={1.1}
              />
            </g>
          ) : (
            <g transform="translate(50,14)">
              <circle r={7.5} fill={OK_COLOR} stroke="#ffffff" strokeWidth={1.5} />
              <path
                d="M-3 0.2l2 2 4-4.2"
                fill="none"
                stroke="#ffffff"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}
        </svg>
      </span>
    );
  }

  /* ---------- Hero Medallion (200×220) ---------- */
  const heroWidth = size ?? 180;
  const heroHeight = Math.round((heroWidth * 220) / 200);
  const gOuter = `${reactId}_o`;
  const gPlate = `${reactId}_p`;
  const gBanner = `${reactId}_b`;
  const gEmb = `${reactId}_e`;
  const gShine = `${reactId}_s`;
  const gHalo = `${reactId}_h`;
  const cShape = `${reactId}_c`;
  const fDrop = `${reactId}_fd`;
  const fEmb = `${reactId}_fe`;
  const pTop = `${reactId}_pt`;
  const pBot = `${reactId}_pb`;

  const lines = wrapBadgeLines(def.name, kind === "skill" ? 13 : 12);
  const titleY = kind === "skill" ? (lines.length === 1 ? 116 : 112) : lines.length === 1 ? 115 : 111;
  const titleFont = kind === "skill" ? (lines.length === 1 ? 13 : 11.8) : lines.length === 1 ? 12.2 : 11.2;
  const lineStep = kind === "skill" ? 13.5 : 13;

  const embCtx = {
    pri: `url(#${gEmb})`,
    glass: meta.emblemGlass,
    acc: accentColor,
    rim: meta.emblemRim,
    hi: meta.emblemHi,
  };

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isInteractive || !wrapRef.current) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const r = wrapRef.current.getBoundingClientRect();
    pointerRef.current = {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    };
    wrapRef.current.classList.add(styles.isHovering);
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0;
        const el = wrapRef.current;
        if (!el) return;
        const { x, y } = pointerRef.current;
        const rx = ((0.5 - y) * 18).toFixed(2);
        const ry = ((x - 0.5) * 22).toFixed(2);
        const angle = (
          Math.atan2(y - 0.5, x - 0.5) * (180 / Math.PI) +
          180
        ).toFixed(1);
        el.style.setProperty("--rx", `${rx}deg`);
        el.style.setProperty("--ry", `${ry}deg`);
        el.style.setProperty("--px", `${(x * 100).toFixed(1)}%`);
        el.style.setProperty("--py", `${(y * 100).toFixed(1)}%`);
        el.style.setProperty("--angle", `${angle}deg`);
      });
    }
  }

  function handlePointerLeave() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    const el = wrapRef.current;
    if (!el) return;
    el.classList.remove(styles.isHovering);
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }

  const shapeClass = kind === "skill" ? styles.shapeHex : styles.shapeSeal;
  const glareClass =
    tier === "senior_adjudicator" ? styles.glareHolo : styles.glareSpec;

  const sunburst =
    kind === "domain" && tier === "senior_adjudicator"
      ? Array.from({ length: 24 }, (_, i) => {
          const a = (i * 15 * Math.PI) / 180;
          return (
            <line
              key={i}
              x1={(100 + 22 * Math.cos(a)).toFixed(1)}
              y1={(98 + 22 * Math.sin(a)).toFixed(1)}
              x2={(100 + 57 * Math.cos(a)).toFixed(1)}
              y2={(98 + 57 * Math.sin(a)).toFixed(1)}
            />
          );
        })
      : null;

  return (
    <div
      className={`${styles.unlockHost} ${unlocking ? styles.isUnlocking : ""} ${className}`.trim()}
      style={{ "--burst-color": meta.burstColor } as CssVars}
    >
      {unlocking ? (
        <div className={styles.unlockBurst} aria-hidden="true">
          <span className={styles.unlockRing} />
          {Array.from({ length: 8 }, (_, i) => (
            <span
              key={i}
              className={styles.unlockDot}
              style={{ "--ba": `${i * 45}deg` } as CssVars}
            />
          ))}
        </div>
      ) : null}
      <div className={styles.badge3d}>
        <div
          ref={wrapRef}
          className={styles.foilWrap}
          style={{ "--shine-delay": `${delaySec}s` } as CssVars}
          onPointerMove={isInteractive ? handlePointerMove : undefined}
          onPointerLeave={isInteractive ? handlePointerLeave : undefined}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 200 220"
            width={heroWidth}
            height={heroHeight}
            role="img"
            aria-label={`ACES ${meta.label} ${kind} badge: ${def.name}`}
            overflow="visible"
          >
            <defs>
              <linearGradient id={gOuter} x1="12%" y1="6%" x2="88%" y2="94%">
                <GradStops colors={meta.outerGrad} />
              </linearGradient>
              <linearGradient id={gPlate} x1="0%" y1="0%" x2="100%" y2="100%">
                <GradStops colors={meta.plateGrad} />
              </linearGradient>
              <linearGradient id={gBanner} x1="0%" y1="0%" x2="100%" y2="100%">
                <GradStops colors={meta.bannerFill} />
              </linearGradient>
              <linearGradient id={gEmb} x1="0%" y1="0%" x2="100%" y2="100%">
                <GradStops colors={meta.emblemGrad} />
              </linearGradient>
              <linearGradient id={gShine} x1="0%" y1="0%" x2="100%" y2="0%">
                <GradStops colors={meta.shineStops} />
              </linearGradient>
              <radialGradient id={gHalo} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={meta.iconGlow} stopOpacity={1} />
                <stop offset="100%" stopColor={meta.iconGlow} stopOpacity={0} />
              </radialGradient>
              <clipPath id={cShape}>
                {kind === "skill" ? (
                  <polygon points={hexPoints(84)} />
                ) : (
                  <circle cx={100} cy={98} r={82} />
                )}
              </clipPath>
              {kind === "domain" ? (
                <>
                  <path id={pTop} d="M 30.5,98 A 69.5,69.5 0 0,1 169.5,98" />
                  <path id={pBot} d="M 27,98 A 73,73 0 0,0 173,98" />
                </>
              ) : null}
              <filter id={fDrop} x="-25%" y="-25%" width="150%" height="150%">
                <feDropShadow
                  dx={0}
                  dy={8}
                  stdDeviation={7}
                  floodColor="#040a18"
                  floodOpacity={isLocked ? 0.28 : 0.42}
                />
              </filter>
              <filter id={fEmb} x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow
                  dx={0}
                  dy={1.4}
                  stdDeviation={1.1}
                  floodColor="#020617"
                  floodOpacity={meta.isLightPlate ? 0.24 : 0.48}
                />
              </filter>
            </defs>

            {kind === "domain" ? (
              <g
                className={
                  isLocked
                    ? undefined
                    : tier === "senior_adjudicator"
                      ? styles.acesOrbitFast
                      : styles.acesOrbit
                }
                opacity={isLocked ? 0.45 : 0.88}
              >
                <circle
                  cx={100}
                  cy={98}
                  r={87}
                  fill="none"
                  stroke={meta.dashColor}
                  strokeWidth={1.3}
                  strokeDasharray="3 6"
                />
                {[0, 90, 180, 270].map((deg) => {
                  const a = (deg * Math.PI) / 180;
                  return (
                    <circle
                      key={deg}
                      cx={Number((100 + 87 * Math.cos(a)).toFixed(1))}
                      cy={Number((98 + 87 * Math.sin(a)).toFixed(1))}
                      r={2.2}
                      fill={meta.rimColor}
                    />
                  );
                })}
                {tier === "senior_adjudicator" ? (
                  <circle
                    cx={100}
                    cy={11}
                    r={3.6}
                    fill="#fff3c4"
                    stroke="#b7791f"
                    strokeWidth={1.2}
                  />
                ) : null}
              </g>
            ) : null}

            <g filter={`url(#${fDrop})`}>
              {kind === "skill" ? (
                <>
                  <polygon
                    points={hexPoints(84)}
                    fill={`url(#${gOuter})`}
                    stroke={meta.rimColor}
                    strokeOpacity={isLocked ? 1 : 0.7}
                    strokeWidth={isLocked ? 1.4 : 1.2}
                    strokeDasharray={isLocked ? "6 4" : undefined}
                  />
                  <polygon points={hexPoints(76)} fill={meta.trench} />
                  <g clipPath={`url(#${cShape})`}>
                    <polygon
                      points={hexPoints(72.5)}
                      fill={`url(#${gPlate})`}
                      stroke={meta.rimColor}
                      strokeOpacity={0.32}
                      strokeWidth={1}
                    />
                    <g
                      opacity={tier === "calibrated" ? 0.05 : 0.07}
                      fill={tier === "calibrated" ? "#0a3594" : "#ffffff"}
                    >
                      <polygon points="36,120 112,44 128,44 52,120" />
                      <polygon points="56,142 138,60 148,60 66,142" />
                      <rect x={136} y={42} width={9} height={9} rx={1} />
                    </g>
                  </g>
                  <polygon
                    className={isLocked ? undefined : styles.acesDash}
                    points={hexPoints(65)}
                    fill="none"
                    stroke={meta.dashColor}
                    strokeOpacity={isLocked ? 0.45 : 0.72}
                    strokeWidth={1.35}
                    strokeDasharray={isLocked ? "4 5" : "44 16 10 16"}
                  />
                  <circle cx={100} cy={76} r={27} fill={`url(#${gHalo})`} />
                  {showCrest ? (
                    <AcesMicroCrest
                      cx={100}
                      cy={35.5}
                      scale={0.018}
                      color={meta.crestColor}
                    />
                  ) : null}
                  <DiamondPips
                    count={meta.pips}
                    cx={100}
                    cy={showCrest ? 47 : 41}
                    fill={meta.pipColor}
                    stroke={meta.pipStroke}
                  />
                  <g transform="translate(78.4,54.4) scale(0.90)" filter={`url(#${fEmb})`}>
                    {renderSculptedEmblem(id, embCtx)}
                  </g>
                </>
              ) : (
                <>
                  <circle
                    cx={100}
                    cy={98}
                    r={82}
                    fill={`url(#${gOuter})`}
                    stroke={meta.rimColor}
                    strokeOpacity={isLocked ? 1 : 0.72}
                    strokeWidth={isLocked ? 1.4 : 1.2}
                    strokeDasharray={isLocked ? "5 4" : undefined}
                  />
                  <circle cx={100} cy={98} r={61} fill={meta.trench} />
                  <text
                    fontFamily="ui-monospace,SFMono-Regular,Menlo,monospace"
                    fontWeight={700}
                    fontSize={8.2}
                    letterSpacing={1.8}
                    fill={meta.bezelText}
                  >
                    <textPath href={`#${pTop}`} startOffset="50%" textAnchor="middle">
                      ACES VERIFIED DOMAIN
                    </textPath>
                  </text>
                  <text
                    fontFamily="ui-monospace,SFMono-Regular,Menlo,monospace"
                    fontWeight={700}
                    fontSize={7.8}
                    letterSpacing={1.4}
                    fill={meta.bezelText}
                  >
                    <textPath href={`#${pBot}`} startOffset="50%" textAnchor="middle">
                      {def.code} · CREDENTIALED
                    </textPath>
                  </text>
                  <polygon points="30,94.2 33.8,98 30,101.8 26.2,98" fill={meta.rimColor} />
                  <polygon points="170,94.2 173.8,98 170,101.8 166.2,98" fill={meta.rimColor} />
                  <g clipPath={`url(#${cShape})`}>
                    <circle
                      cx={100}
                      cy={98}
                      r={58}
                      fill={`url(#${gPlate})`}
                      stroke={meta.rimColor}
                      strokeOpacity={0.55}
                      strokeWidth={1.4}
                    />
                    {sunburst ? (
                      <g opacity={0.14} stroke="#f6d57a" strokeWidth={1}>
                        {sunburst}
                      </g>
                    ) : null}
                    <circle
                      cx={100}
                      cy={98}
                      r={53}
                      fill="none"
                      stroke={meta.rimColor}
                      strokeOpacity={0.22}
                      strokeWidth={0.9}
                      strokeDasharray="2 3"
                    />
                    <circle
                      cx={100}
                      cy={98}
                      r={45}
                      fill="none"
                      stroke={meta.dashColor}
                      strokeOpacity={0.2}
                      strokeWidth={0.8}
                    />
                  </g>
                  <circle cx={100} cy={77} r={25} fill={`url(#${gHalo})`} />
                  {showCrest ? (
                    <AcesMicroCrest
                      cx={100}
                      cy={47.5}
                      scale={0.019}
                      color={meta.crestColor}
                    />
                  ) : null}
                  <g transform="translate(78.4,55.4) scale(0.90)" filter={`url(#${fEmb})`}>
                    {renderSculptedEmblem(id, embCtx)}
                  </g>
                </>
              )}

              <text
                x={100}
                y={titleY}
                textAnchor="middle"
                fontFamily="system-ui,-apple-system,Segoe UI,sans-serif"
                fontWeight={800}
                fontSize={titleFont}
                fill={meta.titleColor}
              >
                {lines.map((line, idx) => (
                  <tspan key={line} x={100} dy={idx === 0 ? 0 : lineStep}>
                    {line}
                  </tspan>
                ))}
              </text>

              {kind === "skill" ? (
                <text
                  x={100}
                  y={lines.length === 1 ? 133 : 141}
                  textAnchor="middle"
                  fontFamily="ui-monospace,SFMono-Regular,Menlo,monospace"
                  fontWeight={700}
                  fontSize={7.8}
                  letterSpacing={1.05}
                  fill={meta.codeColor}
                >
                  SKILL · {def.shortCode}
                </text>
              ) : (
                <DiamondPips
                  count={meta.pips}
                  cx={100}
                  cy={140}
                  fill={meta.pipColor}
                  stroke={meta.pipStroke}
                />
              )}

              <g clipPath={`url(#${cShape})`}>
                {isLocked ? (
                  <rect
                    className={styles.acesScan}
                    style={{ "--shine-delay": `${delaySec}s` } as CssVars}
                    x={0}
                    y={92}
                    width={200}
                    height={10}
                    fill={`url(#${gShine})`}
                  />
                ) : (
                  <g
                    className={styles.acesShine}
                    style={{ "--shine-delay": `${delaySec}s` } as CssVars}
                  >
                    <rect x={64} y={-50} width={38} height={310} fill={`url(#${gShine})`} />
                    <rect x={110} y={-50} width={10} height={310} fill="#ffffff" fillOpacity={0.34} />
                  </g>
                )}
              </g>

              <polygon
                points="28,178 172,178 180,192 172,206 28,206 20,192"
                fill={`url(#${gBanner})`}
                stroke={meta.bannerStroke}
                strokeWidth={1.4}
              />
              <text
                x={100}
                y={195.8}
                textAnchor="middle"
                fontFamily="system-ui,-apple-system,Segoe UI,sans-serif"
                fontWeight={800}
                fontSize={meta.bannerFont}
                letterSpacing={1.15}
                fill={meta.bannerText}
              >
                {meta.bannerLabel}
              </text>
            </g>

            {tier === "senior_adjudicator" ? (
              kind === "skill" ? (
                <>
                  <Star4 cx={31} cy={56} s={8} color="#fff3c4" delay={0.2} dur={2.5} />
                  <Star4 cx={171} cy={138} s={9} color="#f6d57a" delay={1.1} dur={3} />
                  <Star4 cx={40} cy={152} s={6} color="#ffe599" delay={1.8} dur={2.3} />
                </>
              ) : (
                <>
                  <Star4 cx={22} cy={66} s={7.5} color="#fff3c4" delay={0.4} dur={2.7} />
                  <Star4 cx={180} cy={126} s={8.5} color="#f6d57a" delay={1.3} dur={3.1} />
                  <Star4 cx={32} cy={148} s={5.5} color="#ffe599" delay={2} dur={2.4} />
                </>
              )
            ) : null}

            <StatusStamp
              x={kind === "skill" ? 162 : 160}
              y={kind === "skill" ? 52 : 40}
              tier={tier}
            />
          </svg>
          {isInteractive ? (
            <div
              className={`${styles.glare} ${shapeClass} ${glareClass}`}
              aria-hidden="true"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
