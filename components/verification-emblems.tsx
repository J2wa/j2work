import type { ReactNode } from "react";
import type { BadgeId } from "@/lib/verification-badges";
import styles from "./verification-badge.module.css";

export interface EmblemRenderCtx {
  pri: string;
  glass: string;
  acc: string;
  rim: string;
  hi: string;
}

export function hexPoints(r: number, cx = 100, cy = 98): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
}

export function wrapBadgeLines(text: string, maxChars = 13): string[] {
  const words = text.split(/\s+/);
  if (text.length <= maxChars || words.length < 2) return [text];
  let best = [text];
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(" ");
    const l2 = words.slice(i).join(" ");
    const longest = Math.max(l1.length, l2.length);
    const diff =
      Math.abs(l1.length - l2.length) + (longest > maxChars + 4 ? 10 : 0);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = [l1, l2];
    }
  }
  return best;
}

export function AcesMicroCrest({
  cx,
  cy,
  scale,
  color,
}: {
  cx: number;
  cy: number;
  scale: number;
  color: string;
}) {
  return (
    <g
      transform={`translate(${cx},${cy}) scale(${scale}) translate(-641,-555)`}
      fill={color}
      opacity={0.9}
    >
      <path d="M342 783L797 327V706H863V452H940V783H720V517L528 706H672V783Z" />
      <rect x={863} y={327} width={77} height={78} />
    </g>
  );
}

export function renderSculptedEmblem(
  id: BadgeId,
  ctx: EmblemRenderCtx,
): ReactNode {
  const { pri, glass, acc, rim, hi } = ctx;
  switch (id) {
    case "annotation":
      return (
        <>
          <g className={styles.emBracket}>
            <path
              d="M6 16V9L9 6h7M32 6h7l3 3v7M42 32v7l-3 3h-7M16 42H9l-3-3v-7"
              fill="none"
              stroke={pri}
              strokeWidth={3.2}
              strokeLinejoin="miter"
            />
            <path
              d="M6 16V9L9 6h7M32 6h7l3 3v7M42 32v7l-3 3h-7M16 42H9l-3-3v-7"
              fill="none"
              stroke={rim}
              strokeWidth={0.9}
              strokeOpacity={0.7}
              strokeLinejoin="miter"
            />
            <rect x={4} y={4} width={4.2} height={4.2} fill={acc} />
            <rect x={39.8} y={4} width={4.2} height={4.2} fill={acc} />
            <rect x={4} y={39.8} width={4.2} height={4.2} fill={acc} />
            <rect x={39.8} y={39.8} width={4.2} height={4.2} fill={acc} />
          </g>
          <polygon
            points="24,11 37,24 24,37 11,24"
            fill={glass}
            stroke={pri}
            strokeWidth={2}
            strokeLinejoin="miter"
          />
          <path
            d="M24 14v5M24 29v5M14 24h5M29 24h5"
            stroke={rim}
            strokeWidth={1.4}
            strokeOpacity={0.75}
          />
          <rect
            className={styles.emGlowNode}
            x={20.5}
            y={20.5}
            width={7}
            height={7}
            fill={acc}
            stroke={rim}
            strokeWidth={0.8}
          />
        </>
      );

    case "rlhf":
      return (
        <>
          <path
            d="M7 15h14l3 3v19H7V15z"
            fill={glass}
            stroke={pri}
            strokeWidth={1.8}
            strokeLinejoin="miter"
          />
          <line
            x1={11}
            y1={22}
            x2={18}
            y2={22}
            stroke={rim}
            strokeWidth={1.8}
            strokeOpacity={0.55}
          />
          <line
            x1={11}
            y1={27}
            x2={19}
            y2={27}
            stroke={rim}
            strokeWidth={1.8}
            strokeOpacity={0.4}
          />
          <line
            x1={11}
            y1={32}
            x2={16}
            y2={32}
            stroke={rim}
            strokeWidth={1.8}
            strokeOpacity={0.3}
          />
          <g className={styles.emLift}>
            <path
              d="M22 9h16l4 4v21H22V9z"
              fill={pri}
              stroke={rim}
              strokeWidth={1.2}
              strokeLinejoin="miter"
            />
            <polygon
              points="32,14 36.2,18.2 32,22.4 27.8,18.2"
              fill={acc}
              stroke={hi}
              strokeWidth={0.8}
            />
            <line x1={26} y1={26.5} x2={38} y2={26.5} stroke={hi} strokeWidth={2} />
            <line
              x1={26}
              y1={30.5}
              x2={34}
              y2={30.5}
              stroke={hi}
              strokeWidth={1.8}
              strokeOpacity={0.75}
            />
          </g>
          <polygon
            points="6,41 42,41 40,43.5 8,43.5"
            fill={acc}
            fillOpacity={0.85}
          />
        </>
      );

    case "redteam":
      return (
        <>
          <polygon
            points="24,5 39,10 39,24 24,42"
            fill={glass}
            stroke={pri}
            strokeWidth={1.8}
            strokeLinejoin="miter"
          />
          <polygon
            points="24,5 9,10 9,24 24,42"
            fill={pri}
            stroke={rim}
            strokeWidth={1}
            strokeLinejoin="miter"
          />
          <polygon
            points="23.5,11 25,11 21,25 27,23 22,36 25,24 19,26"
            fill={acc}
          />
          <g className={styles.emReticle}>
            <circle
              cx={24}
              cy={24}
              r={16.5}
              fill="none"
              stroke={acc}
              strokeWidth={1.4}
              strokeDasharray="6 5"
            />
            <line x1={24} y1={3.5} x2={24} y2={9} stroke={acc} strokeWidth={2.1} />
            <line x1={24} y1={39} x2={24} y2={44.5} stroke={acc} strokeWidth={2.1} />
            <line x1={3.5} y1={24} x2={9} y2={24} stroke={acc} strokeWidth={2.1} />
            <line x1={39} y1={24} x2={44.5} y2={24} stroke={acc} strokeWidth={2.1} />
          </g>
        </>
      );

    case "mos":
      return (
        <>
          <path d="M6 34a20 20 0 0 1 36 0" fill={glass} stroke={pri} strokeWidth={1.4} />
          <rect
            className={styles.emEq1}
            x={8}
            y={21}
            width={4.4}
            height={12}
            fill={pri}
            stroke={rim}
            strokeWidth={0.6}
          />
          <rect
            className={styles.emEq2}
            x={15}
            y={13}
            width={4.4}
            height={22}
            fill={pri}
            stroke={rim}
            strokeWidth={0.6}
          />
          <rect
            className={styles.emEq3}
            x={22}
            y={8}
            width={4.4}
            height={28}
            fill={pri}
            stroke={rim}
            strokeWidth={0.6}
          />
          <rect
            className={styles.emEq4}
            x={29}
            y={15}
            width={4.4}
            height={20}
            fill={pri}
            stroke={rim}
            strokeWidth={0.6}
          />
          <rect
            className={styles.emEq5}
            x={36}
            y={20}
            width={4.4}
            height={14}
            fill={pri}
            stroke={rim}
            strokeWidth={0.6}
          />
          <path
            d="M5 31L13 28L24 14L34 25L43 19"
            fill="none"
            stroke={acc}
            strokeWidth={2.5}
            strokeLinejoin="miter"
          />
          <rect
            className={styles.emGlowNode}
            x={21.5}
            y={11.5}
            width={5.5}
            height={5.5}
            fill={acc}
            stroke={rim}
            strokeWidth={0.8}
          />
        </>
      );

    case "transcription":
      return (
        <>
          <rect className={styles.emEq1} x={4} y={19} width={3.4} height={10} fill={acc} />
          <rect className={styles.emEq3} x={9.5} y={12} width={3.4} height={24} fill={acc} />
          <rect className={styles.emEq2} x={15} y={17} width={3.4} height={14} fill={acc} />
          <polygon points="20,21 23,24 20,27 21.6,27 24.6,24 21.6,21" fill={rim} />
          <path
            d="M25 8h13l5 5v27H25V8z"
            fill={glass}
            stroke={pri}
            strokeWidth={2.2}
            strokeLinejoin="miter"
          />
          <polygon points="38,8 43,13 38,13" fill={pri} />
          <line x1={29} y1={19} x2={39} y2={19} stroke={pri} strokeWidth={2.6} />
          <line
            x1={29}
            y1={25}
            x2={39}
            y2={25}
            stroke={rim}
            strokeWidth={2.2}
            strokeOpacity={0.85}
          />
          <line
            x1={29}
            y1={31}
            x2={34.5}
            y2={31}
            stroke={rim}
            strokeWidth={2.2}
            strokeOpacity={0.7}
          />
          <rect
            className={styles.emGlowNode}
            x={36.2}
            y={28.6}
            width={3.4}
            height={5.2}
            fill={acc}
          />
        </>
      );

    case "vision":
      return (
        <>
          <polygon
            points="15,6 33,6 42,15 42,33 33,42 15,42 6,33 6,15"
            fill={glass}
            stroke={pri}
            strokeWidth={2.8}
            strokeLinejoin="miter"
          />
          <polygon
            points="18,12 30,12 36,18 36,30 30,36 18,36 12,30 12,18"
            fill={pri}
            fillOpacity={0.32}
            stroke={rim}
            strokeWidth={1.1}
          />
          <path d="M24 6v4M24 38v4M6 24h4M38 24h4" stroke={rim} strokeWidth={1.8} />
          <polygon
            points="24,16 32,24 24,32 16,24"
            fill={pri}
            stroke={rim}
            strokeWidth={1}
          />
          <rect x={21} y={21} width={6} height={6} fill={acc} />
          <rect className={styles.emScan} x={9} y={22.8} width={30} height={2.4} fill={acc} />
        </>
      );

    case "code":
      return (
        <>
          <polygon
            points="16,12 19,15 9.5,24 19,33 16,36 4,24"
            fill={pri}
            stroke={rim}
            strokeWidth={0.9}
            strokeLinejoin="miter"
          />
          <polygon
            points="32,12 29,15 38.5,24 29,33 32,36 44,24"
            fill={pri}
            stroke={rim}
            strokeWidth={0.9}
            strokeLinejoin="miter"
          />
          <polygon
            points="27,7 31,7 21,41 17,41"
            fill={acc}
            stroke={rim}
            strokeWidth={0.7}
          />
          <rect className={styles.emGlowNode} x={28.5} y={7} width={4.5} height={4.5} fill={acc} />
          <rect className={styles.emGlowNode} x={15} y={36.5} width={4.5} height={4.5} fill={acc} />
        </>
      );

    case "prompt":
      return (
        <>
          <g className={styles.emLift}>
            <polygon
              points="11,31 32,10 38,16 17,37 9,39"
              fill={pri}
              stroke={rim}
              strokeWidth={1}
              strokeLinejoin="miter"
            />
            <polygon
              points="28,14 32,10 38,16 34,20"
              fill={glass}
              stroke={rim}
              strokeWidth={0.9}
            />
            <polygon
              points="11,31 17,37 9,39"
              fill={glass}
              stroke={rim}
              strokeWidth={0.9}
            />
            <line x1={9} y1={39} x2={14.5} y2={33.5} stroke={acc} strokeWidth={1.6} />
            <path
              d="M37 7l1.3 3.2L41.5 11.5l-3.2 1.3L37 16l-1.3-3.2L32.5 11.5l3.2-1.3z"
              fill={acc}
            />
          </g>
          <rect className={styles.emGlowNode} x={4} y={39} width={4.8} height={4.8} fill={acc} />
        </>
      );

    case "sea":
      return (
        <>
          <path
            d="M12 10a16 16 0 0 1 24 0M12 38a16 16 0 0 0 24 0"
            fill="none"
            stroke={rim}
            strokeWidth={1.1}
            strokeOpacity={0.45}
            strokeDasharray="3 3"
          />
          <path
            d="M6 10h20l3 3v12H16l-5 5v-5H6V10z"
            fill={glass}
            stroke={pri}
            strokeWidth={2}
            strokeLinejoin="miter"
          />
          <path
            d="M18 19h22l3 3v13h-5v5l-5-5H18V19z"
            fill={pri}
            stroke={rim}
            strokeWidth={1.1}
            strokeLinejoin="miter"
          />
          <rect x={23} y={24} width={12} height={2.4} fill={acc} />
          <rect x={23} y={28.5} width={8} height={2.4} fill={rim} fillOpacity={0.88} />
          <path
            className={styles.emWaveRing}
            d="M36 9a7 7 0 0 1 6 6"
            fill="none"
            stroke={acc}
            strokeWidth={2.1}
          />
        </>
      );

    case "qa":
      return (
        <>
          <rect x={6} y={30} width={6.5} height={11} fill={glass} stroke={pri} strokeWidth={1.2} />
          <rect x={15.5} y={21} width={6.5} height={20} fill={pri} stroke={rim} strokeWidth={0.9} />
          <rect
            x={25}
            y={13}
            width={6.5}
            height={28}
            fill={acc}
            fillOpacity={0.85}
            stroke={rim}
            strokeWidth={0.8}
          />
          <g className={styles.emLoupe}>
            <circle cx={29} cy={21} r={10.5} fill={glass} stroke={pri} strokeWidth={3.2} />
            <circle cx={29} cy={21} r={10.5} fill="none" stroke={rim} strokeWidth={0.9} />
            <polygon points="36.5,26.5 44,34 41,37 33.5,29.5" fill={pri} stroke={rim} strokeWidth={0.9} />
            <rect x={27} y={19} width={4} height={4} fill={acc} />
          </g>
        </>
      );

    case "medical":
      return (
        <>
          <polygon
            points="17,6 31,6 31,17 42,17 42,31 31,31 31,42 17,42 17,31 6,31 6,17 17,17"
            fill={pri}
            stroke={rim}
            strokeWidth={1.2}
            strokeLinejoin="miter"
          />
          <polygon
            points="19.5,9 28.5,9 28.5,19.5 39,19.5 39,28.5 28.5,28.5 28.5,39 19.5,39 19.5,28.5 9,28.5 9,19.5 19.5,19.5"
            fill={glass}
          />
          <path
            className={styles.emEcg}
            d="M8 24h7l3-7 4 14 4-10 3 3h11"
            fill="none"
            stroke={acc}
            strokeWidth={2.7}
            strokeLinejoin="miter"
          />
          <rect className={styles.emGlowNode} x={38} y={21.8} width={4.4} height={4.4} fill={acc} />
        </>
      );

    case "legal":
      return (
        <>
          <polygon points="22,12 26,12 27.5,36 20.5,36" fill={pri} stroke={rim} strokeWidth={0.9} />
          <polygon points="12,37 36,37 39,42 9,42" fill={pri} stroke={rim} strokeWidth={1.1} />
          <polygon points="24,6 27.5,9.5 24,13 20.5,9.5" fill={acc} />
          <g className={styles.emBalance}>
            <rect x={7} y={11.5} width={34} height={3.2} fill={pri} stroke={rim} strokeWidth={0.8} />
            <polygon
              points="11,15 5,27 17,27"
              fill={glass}
              stroke={acc}
              strokeWidth={1.6}
              strokeLinejoin="miter"
            />
            <polygon points="4.5,27 17.5,27 15.5,30.5 6.5,30.5" fill={pri} stroke={rim} strokeWidth={0.7} />
            <polygon
              points="37,15 31,27 43,27"
              fill={glass}
              stroke={acc}
              strokeWidth={1.6}
              strokeLinejoin="miter"
            />
            <polygon points="30.5,27 43.5,27 41.5,30.5 32.5,30.5" fill={pri} stroke={rim} strokeWidth={0.7} />
          </g>
        </>
      );

    case "vlm":
      return (
        <>
          <polygon
            points="10,7 41,7 41,33 37,33 37,11 10,11"
            fill={glass}
            stroke={rim}
            strokeWidth={0.9}
            strokeOpacity={0.5}
          />
          <polygon
            points="6,12 36,12 36,39 6,39"
            fill={glass}
            stroke={pri}
            strokeWidth={2.4}
            strokeLinejoin="miter"
          />
          <polygon points="9,33 17,23 23,29 27,25 33,33" fill={pri} stroke={rim} strokeWidth={0.8} />
          <rect x={27} y={15.5} width={5.5} height={5.5} fill={acc} />
          <line
            x1={9}
            y1={17}
            x2={21}
            y2={17}
            stroke={rim}
            strokeWidth={1.9}
            strokeOpacity={0.75}
          />
          <rect className={styles.emScan} x={7} y={24} width={28} height={2.4} fill={acc} />
        </>
      );

    case "speech_vla":
      return (
        <>
          <path
            className={styles.emWaveRing}
            d="M12 13a16 16 0 0 0 0 18M36 13a16 16 0 0 1 0 18"
            fill="none"
            stroke={acc}
            strokeWidth={2.1}
          />
          <path
            className={styles.emWaveRing2}
            d="M7.5 8.5a22 22 0 0 0 0 27M40.5 8.5a22 22 0 0 1 0 27"
            fill="none"
            stroke={acc}
            strokeWidth={1.6}
          />
          <path d="M19 8h10l2.5 3v12L29 26H19l-2.5-3V11L19 8z" fill={pri} stroke={rim} strokeWidth={1.1} />
          <line x1={18} y1={14} x2={30} y2={14} stroke={glass} strokeWidth={2} />
          <line x1={18} y1={19} x2={30} y2={19} stroke={glass} strokeWidth={2} />
          <path
            d="M13 21v4l5 5h12l5-5v-4"
            fill="none"
            stroke={pri}
            strokeWidth={2.6}
            strokeLinejoin="miter"
          />
          <rect x={22.5} y={30} width={3} height={9} fill={pri} />
          <polygon points="15,39 33,39 35,42 13,42" fill={pri} stroke={rim} strokeWidth={0.9} />
        </>
      );

    case "finance":
      return (
        <>
          <polygon points="6,14 24,5 42,14" fill={pri} stroke={rim} strokeWidth={1} />
          <rect x={8} y={16} width={5} height={17} fill={glass} stroke={pri} strokeWidth={1.2} />
          <rect x={21.5} y={16} width={5} height={17} fill={glass} stroke={pri} strokeWidth={1.2} />
          <rect x={35} y={16} width={5} height={17} fill={glass} stroke={pri} strokeWidth={1.2} />
          <polygon points="6,35 42,35 44,40 4,40" fill={pri} stroke={rim} strokeWidth={0.9} />
          <g className={styles.emLift}>
            <path d="M8 31L18 22L26 26L38 14" fill="none" stroke={acc} strokeWidth={3} strokeLinejoin="miter" />
            <polygon points="32,14 39.5,12.5 38,20" fill={acc} />
          </g>
        </>
      );

    case "swe":
      return (
        <>
          <path
            d="M17 5v5M24 5v5M31 5v5M17 38v5M24 38v5M31 38v5M5 17h5M5 24h5M5 31h5M38 17h5M38 24h5M38 31h5"
            stroke={pri}
            strokeWidth={2.6}
          />
          <polygon
            points="14,10 34,10 38,14 38,34 34,38 14,38 10,34 10,14"
            fill={pri}
            stroke={rim}
            strokeWidth={1.2}
          />
          <polygon
            points="17,15 31,15 33,17 33,31 31,33 17,33 15,31 15,17"
            fill={glass}
            stroke={rim}
            strokeWidth={0.9}
          />
          <path d="M15 24h5M28 24h5M24 15v5M24 28v5" stroke={acc} strokeWidth={1.6} />
          <rect
            className={styles.emGlowNode}
            x={20}
            y={20}
            width={8}
            height={8}
            fill={acc}
            stroke={rim}
            strokeWidth={0.8}
          />
        </>
      );

    case "music":
      return (
        <>
          <rect className={styles.emEq1} x={7} y={20} width={3.5} height={16} fill={acc} fillOpacity={0.72} />
          <rect className={styles.emEq3} x={12.5} y={13} width={3.5} height={23} fill={acc} fillOpacity={0.72} />
          <rect className={styles.emEq5} x={38} y={17} width={3.5} height={19} fill={acc} fillOpacity={0.72} />
          <g className={styles.emLift}>
            <polygon points="20,10 36,6 36,12 20,16" fill={pri} stroke={rim} strokeWidth={0.8} />
            <rect x={20} y={15} width={3.4} height={18} fill={pri} />
            <rect x={32.6} y={11} width={3.4} height={18} fill={pri} />
            <polygon points="14,31 21,31 23.4,34 21,38 14,38 11.6,34.5" fill={pri} stroke={rim} strokeWidth={0.9} />
            <polygon points="26.6,27 33.6,27 36,30 33.6,34 26.6,34 24.2,30.5" fill={pri} stroke={rim} strokeWidth={0.9} />
            <rect x={26} y={8} width={4} height={4} fill={acc} />
          </g>
        </>
      );

    case "robotics":
      return (
        <>
          <path
            d="M22 36a14 14 0 0 1 18-13"
            fill="none"
            stroke={glass}
            strokeWidth={2}
            strokeDasharray="3 3"
          />
          <polygon points="7,38 25,38 27,42 5,42" fill={pri} stroke={rim} strokeWidth={0.9} />
          <polygon points="12,38 10,23 16,23 19,38" fill={pri} stroke={rim} strokeWidth={0.9} />
          <polygon points="11,22 27,13 30,18 14,26" fill={pri} stroke={rim} strokeWidth={0.9} />
          <circle cx={13} cy={23.5} r={3.6} fill={acc} stroke={rim} strokeWidth={0.9} />
          <circle cx={28} cy={16} r={2.9} fill={acc} stroke={rim} strokeWidth={0.8} />
          <path
            className={styles.emGripL}
            d="M29 14l6-4 4 4"
            fill="none"
            stroke={pri}
            strokeWidth={2.6}
            strokeLinejoin="miter"
          />
          <path
            className={styles.emGripR}
            d="M29 18l6 4 4-4"
            fill="none"
            stroke={pri}
            strokeWidth={2.6}
            strokeLinejoin="miter"
          />
          <rect
            className={styles.emGlowNode}
            x={35}
            y={13.5}
            width={5.2}
            height={5.2}
            fill={acc}
            stroke={rim}
            strokeWidth={0.7}
          />
        </>
      );

    case "sciences":
      return (
        <>
          <polygon
            points="18,6 30,6 30,10 27,10 27,19 39,38 36,41 12,41 9,38 21,19 21,10 18,10"
            fill={glass}
            stroke={pri}
            strokeWidth={2.4}
            strokeLinejoin="miter"
          />
          <polygon
            points="16.5,27 31.5,27 36.8,37.2 34.8,39 13.2,39 11.2,37.2"
            fill={acc}
            fillOpacity={0.82}
          />
          <line x1={21} y1={13} x2={25} y2={13} stroke={rim} strokeWidth={1.3} />
          <line x1={21} y1={17} x2={25} y2={17} stroke={rim} strokeWidth={1.3} />
          <g className={styles.emLift}>
            <rect x={20} y={31} width={3.8} height={3.8} fill={rim} />
            <rect x={26.5} y={21} width={3.2} height={3.2} fill={acc} />
          </g>
        </>
      );

    case "math":
      return (
        <>
          <polygon
            points="24,5 43,24 24,43 5,24"
            fill={glass}
            stroke={rim}
            strokeWidth={0.9}
            strokeOpacity={0.45}
          />
          <line x1={5} y1={24} x2={43} y2={24} stroke={rim} strokeWidth={0.9} strokeOpacity={0.3} />
          <line x1={24} y1={5} x2={24} y2={43} stroke={rim} strokeWidth={0.9} strokeOpacity={0.3} />
          <polygon
            points="11,9 36,9 36,15 20,15 27,24 20,33 36,33 36,39 11,39 11,33.5 19.5,24 11,14.5"
            fill={pri}
            stroke={rim}
            strokeWidth={1}
            strokeLinejoin="miter"
          />
          <rect
            className={styles.emGlowNode}
            x={34}
            y={34}
            width={6.2}
            height={6.2}
            fill={acc}
            stroke={rim}
            strokeWidth={0.8}
          />
        </>
      );

    case "education":
      return (
        <>
          <polygon
            points="7,31 24,36 41,31 41,39 24,43 7,39"
            fill={glass}
            stroke={pri}
            strokeWidth={2}
            strokeLinejoin="miter"
          />
          <line x1={24} y1={36} x2={24} y2={43} stroke={rim} strokeWidth={1.2} />
          <g className={styles.emLift}>
            <polygon
              points="24,7 43,16 24,25 5,16"
              fill={pri}
              stroke={rim}
              strokeWidth={1.2}
              strokeLinejoin="miter"
            />
            <polygon
              points="14,20 24,25 34,20 34,28 24,32 14,28"
              fill={pri}
              fillOpacity={0.85}
              stroke={rim}
              strokeWidth={0.8}
            />
            <path d="M39 18v9" stroke={acc} strokeWidth={2.1} />
            <rect x={36.8} y={26.5} width={4.5} height={4.5} fill={acc} />
          </g>
        </>
      );

    case "cyber":
      return (
        <>
          <polygon
            points="24,4 41,14 41,34 24,44 7,34 7,14"
            fill={pri}
            stroke={rim}
            strokeWidth={1.3}
            strokeLinejoin="miter"
          />
          <polygon
            points="24,10 35.5,17 35.5,31 24,38 12.5,31 12.5,17"
            fill={glass}
            stroke={rim}
            strokeWidth={0.9}
          />
          <path d="M24 10v5M24 33v5M12.5 24h5M30.5 24h5" stroke={acc} strokeWidth={1.6} />
          <polygon
            points="24,17 29.5,20.5 29.5,26.5 24,30 18.5,26.5 18.5,20.5"
            fill={pri}
            stroke={acc}
            strokeWidth={1.3}
          />
          <rect className={styles.emGlowNode} x={22} y={20.5} width={4} height={7} fill={acc} />
        </>
      );
  }
}
