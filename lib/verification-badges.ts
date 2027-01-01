import type { CalibrationDomain, QualityTier } from "./calibration-catalog";

export type BadgeKind = "skill" | "domain";

export type BadgeTier =
  | "locked"
  | "calibrated"
  | "verified_specialist"
  | "senior_adjudicator";

export type BadgeFinish = "enamel" | "metal";

export type SkillBadgeId =
  | "annotation"
  | "rlhf"
  | "redteam"
  | "mos"
  | "transcription"
  | "vision"
  | "code"
  | "prompt"
  | "sea"
  | "qa";

export type DomainBadgeId =
  | "medical"
  | "legal"
  | "vlm"
  | "speech_vla"
  | "finance"
  | "swe"
  | "music"
  | "robotics"
  | "sciences"
  | "math"
  | "education"
  | "cyber";

export type BadgeId = SkillBadgeId | DomainBadgeId;

export interface BadgeDefinition {
  id: BadgeId;
  kind: BadgeKind;
  name: string;
  code: string;
  shortCode: string;
  enamel: string;
  enamelDark: string;
  summary: string;
  live: boolean;
  calibrationDomain?: CalibrationDomain;
  creds?: string;
  keywords: string[];
}

export interface BadgeTierMeta {
  key: BadgeTier;
  label: string;
  shortLabel: string;
  bannerLabel: string;
  bannerFont: number;
  pips: number;
  rank: number;
  swatch: string;
  swatchBorder: string;
  validity: string;
  skillCriteria: string;
  domainCriteria: string;
  outerGrad: readonly string[];
  plateGrad: readonly string[];
  rimColor: string;
  trench: string;
  emblemGrad: readonly string[];
  emblemGlass: string;
  emblemRim: string;
  emblemHi: string;
  iconAccent: string;
  iconGlow: string;
  crestColor: string;
  isLightPlate: boolean;
  titleColor: string;
  codeColor: string;
  bezelText: string;
  bannerFill: readonly string[];
  bannerStroke: string;
  bannerText: string;
  pipColor: string;
  pipStroke: string;
  dashColor: string;
  burstColor: string;
  shineStops: readonly string[];
  pillBg: string;
  pillBorder: string;
  pillText: string;
}

export interface ResolvedBadge extends BadgeDefinition {
  tier: BadgeTier;
  earned: boolean;
  declared: boolean;
  proofLabel: string;
  actionHref: string;
  actionLabel: string;
  fullReload: boolean;
}

export interface ApplicantBadgeInput {
  specialistProfile: {
    primaryDomain: CalibrationDomain;
    qualityTier: QualityTier;
    calibrationScore: number | null;
    iaaScore: number | null;
    credentialVerified: boolean;
    ndaSigned: boolean;
    podReady: boolean;
  } | null;
  passedCalibrationDomains: CalibrationDomain[];
  skills: string[];
  languages: string[];
  interestedRoles: string[];
  expertisePaths: string[];
  talentCardVerified: boolean;
  approvedVoiceVerification: boolean;
  passedLinguistAssessment: boolean;
}

export interface ReadinessItem {
  id: string;
  label: string;
  detail: string;
  complete: boolean;
  href: string;
  actionLabel: string;
}

export interface ProfileReadinessInput {
  name: string;
  timeZone: string;
  availableHoursPerWeek: number | null;
  hasProfilePhoto?: boolean;
  emailVerificationEnabled: boolean;
  emailVerified: boolean;
  resumeName: string | null;
  skills: string[];
  languages: string[];
  hasTalentCard: boolean;
  passedCalibrationCount: number;
  qualityTier: QualityTier | null;
  talentPoolOptedIn: boolean;
}

export interface ProfileReadiness {
  percent: number;
  completedCount: number;
  totalCount: number;
  nextStep: ReadinessItem | null;
  items: ReadinessItem[];
}

export const BADGE_TIERS: Record<BadgeTier, BadgeTierMeta> = {
  calibrated: {
    key: "calibrated",
    label: "Calibrated",
    shortLabel: "Calibrated",
    bannerLabel: "CALIBRATED",
    bannerFont: 10.5,
    pips: 1,
    rank: 1,
    swatch: "#2f7bff",
    swatchBorder: "#0a3594",
    validity: "Valid 12 months",
    skillCriteria:
      "Passed the ACES rubric-based skill calibration assessment (≥ 80%) with calibrated task rationale.",
    domainCriteria:
      "Passed the domain calibration exam (≥ 80%) inside ACES Careers.",
    outerGrad: [
      "#072770",
      "#0a3594",
      "#2f7bff",
      "#7db0ff",
      "#0a3594",
      "#061b4d",
    ],
    plateGrad: ["#f5f8ff", "#e4eeff", "#cfdffb"],
    rimColor: "#9ec4ff",
    trench: "#061b4d",
    emblemGrad: ["#1e56cc", "#0a3594", "#061b4d"],
    emblemGlass: "rgba(47,123,255,0.22)",
    emblemRim: "#7db0ff",
    emblemHi: "#ffffff",
    iconAccent: "#0a3594",
    iconGlow: "rgba(47,123,255,0.24)",
    crestColor: "#0a3594",
    isLightPlate: true,
    titleColor: "#0c1b36",
    codeColor: "#0a3594",
    bezelText: "#e8f1ff",
    bannerFill: ["#072770", "#0a3594", "#061b4d"],
    bannerStroke: "#5b9aff",
    bannerText: "#ffffff",
    pipColor: "#0a3594",
    pipStroke: "#9ec4ff",
    dashColor: "#2f7bff",
    burstColor: "#2f7bff",
    shineStops: [
      "rgba(255,255,255,0)",
      "rgba(204,230,255,0.58)",
      "rgba(255,255,255,0.88)",
      "rgba(204,230,255,0.4)",
      "rgba(255,255,255,0)",
    ],
    pillBg: "#edf3fc",
    pillBorder: "#9ec4ff",
    pillText: "#0a3594",
  },
  verified_specialist: {
    key: "verified_specialist",
    label: "Verified Specialist",
    shortLabel: "Verified",
    bannerLabel: "VERIFIED SPECIALIST",
    bannerFont: 9.5,
    pips: 2,
    rank: 2,
    swatch: "#0f9d6b",
    swatchBorder: "#cbd5e1",
    validity: "Valid 12 months",
    skillCriteria:
      "Calibrated + ≥ 90% QA/IAA acceptance across production tasks with active NDA signed.",
    domainCriteria:
      "Calibrated + verified professional credential (PRC MD/RN, Bar, CPA, or portfolio) + NDA signed + ≥ 90% QA/IAA.",
    outerGrad: [
      "#475569",
      "#94a3b8",
      "#f1f5f9",
      "#cbd5e1",
      "#64748b",
      "#334155",
    ],
    plateGrad: ["#16294c", "#0c1b36", "#071226"],
    rimColor: "#e2e8f0",
    trench: "#050b18",
    emblemGrad: ["#f8fafc", "#cbd5e1", "#64748b"],
    emblemGlass: "rgba(52,211,153,0.20)",
    emblemRim: "#ffffff",
    emblemHi: "#ecfdf5",
    iconAccent: "#34d399",
    iconGlow: "rgba(15,157,107,0.34)",
    crestColor: "#cbd5e1",
    isLightPlate: false,
    titleColor: "#f8fafc",
    codeColor: "#6ee7b7",
    bezelText: "#0c1b36",
    bannerFill: ["#0c1b36", "#0f6938", "#0a3a26"],
    bannerStroke: "#34d399",
    bannerText: "#ecfdf5",
    pipColor: "#34d399",
    pipStroke: "#d1fae5",
    dashColor: "#34d399",
    burstColor: "#34d399",
    shineStops: [
      "rgba(255,255,255,0)",
      "rgba(167,243,208,0.42)",
      "rgba(255,255,255,0.82)",
      "rgba(226,232,240,0.4)",
      "rgba(255,255,255,0)",
    ],
    pillBg: "#0c1b36",
    pillBorder: "#34d399",
    pillText: "#ecfdf5",
  },
  senior_adjudicator: {
    key: "senior_adjudicator",
    label: "Senior Adjudicator",
    shortLabel: "Senior",
    bannerLabel: "SENIOR ADJUDICATOR",
    bannerFont: 9.5,
    pips: 3,
    rank: 3,
    swatch: "#f6d57a",
    swatchBorder: "#85530d",
    validity: "Valid 24 months",
    skillCriteria:
      "Verified Specialist + rubric/gold-set authorship, adjudication authority, and ACES QA lead endorsement.",
    domainCriteria:
      "Verified Specialist + practising senior domain lead with client-facing adjudication sign-off & gold-set ownership.",
    outerGrad: [
      "#6e4309",
      "#b7791f",
      "#f6d57a",
      "#fff3c4",
      "#d69e2e",
      "#85530d",
    ],
    plateGrad: ["#15254d", "#0b1633", "#060c1f"],
    rimColor: "#fff3c4",
    trench: "#040814",
    emblemGrad: ["#fff3c4", "#f6d57a", "#b7791f"],
    emblemGlass: "rgba(246,213,122,0.20)",
    emblemRim: "#fffbeb",
    emblemHi: "#ffffff",
    iconAccent: "#f6d57a",
    iconGlow: "rgba(246,213,122,0.34)",
    crestColor: "#f6d57a",
    isLightPlate: false,
    titleColor: "#fffbeb",
    codeColor: "#f6d57a",
    bezelText: "#2c1904",
    bannerFill: ["#4d2e05", "#85530d", "#3b2204"],
    bannerStroke: "#f6d57a",
    bannerText: "#fff8dc",
    pipColor: "#f6d57a",
    pipStroke: "#fffbeb",
    dashColor: "#f6d57a",
    burstColor: "#f6d57a",
    shineStops: [
      "rgba(255,243,196,0)",
      "rgba(246,213,122,0.52)",
      "rgba(255,255,255,0.94)",
      "rgba(246,213,122,0.45)",
      "rgba(255,243,196,0)",
    ],
    pillBg: "#0b1633",
    pillBorder: "#e5b84b",
    pillText: "#fef3c7",
  },
  locked: {
    key: "locked",
    label: "Locked",
    shortLabel: "Locked",
    bannerLabel: "LOCKED",
    bannerFont: 10.5,
    pips: 0,
    rank: 0,
    swatch: "#94a3b8",
    swatchBorder: "#64748b",
    validity: "Not yet earned",
    skillCriteria:
      "Complete the corresponding ACES verification or domain calibration assessment to unlock this skill badge.",
    domainCriteria:
      "Pass the domain calibration exam (≥ 80%) or complete credential review inside ACES Careers to unlock.",
    outerGrad: [
      "#475569",
      "#64748b",
      "#94a3b8",
      "#64748b",
      "#475569",
      "#334155",
    ],
    plateGrad: ["#1e293b", "#141c2c", "#0f172a"],
    rimColor: "#94a3b8",
    trench: "#090e1a",
    emblemGrad: ["#94a3b8", "#64748b", "#334155"],
    emblemGlass: "rgba(148,163,184,0.14)",
    emblemRim: "#cbd5e1",
    emblemHi: "#e2e8f0",
    iconAccent: "#94a3b8",
    iconGlow: "rgba(148,163,184,0.14)",
    crestColor: "#64748b",
    isLightPlate: false,
    titleColor: "#cbd5e1",
    codeColor: "#94a3b8",
    bezelText: "#cbd5e1",
    bannerFill: ["#1e293b", "#334155", "#0f172a"],
    bannerStroke: "#64748b",
    bannerText: "#cbd5e1",
    pipColor: "#64748b",
    pipStroke: "#94a3b8",
    dashColor: "#64748b",
    burstColor: "#94a3b8",
    shineStops: [
      "rgba(148,163,184,0)",
      "rgba(148,163,184,0.18)",
      "rgba(226,232,240,0.32)",
      "rgba(148,163,184,0.14)",
      "rgba(148,163,184,0)",
    ],
    pillBg: "#f1f5f9",
    pillBorder: "#cbd5e1",
    pillText: "#475569",
  },
};

export const SKILL_BADGES: readonly BadgeDefinition[] = [
  {
    id: "annotation",
    kind: "skill",
    name: "Data Annotation",
    code: "SKL-ANN",
    shortCode: "ANN",
    enamel: "#38bdf8",
    enamelDark: "#0284c7",
    summary:
      "Bounding boxes, semantic segmentation, spans, and taxonomy precision.",
    live: false,
    keywords: ["annotation", "annotator", "label", "labeling", "segmentation", "lidar"],
  },
  {
    id: "rlhf",
    kind: "skill",
    name: "RLHF & Preference",
    code: "SKL-RLHF",
    shortCode: "RLHF",
    enamel: "#34d399",
    enamelDark: "#059669",
    summary:
      "Pairwise preference ranking, rubric grading, and grounded feedback writing.",
    live: false,
    keywords: ["rlhf", "preference", "rubric", "rating", "eval", "evaluator", "ai training"],
  },
  {
    id: "redteam",
    kind: "skill",
    name: "AI Red Teaming",
    code: "SKL-RED",
    shortCode: "RED",
    enamel: "#fb7185",
    enamelDark: "#e11d48",
    summary:
      "Adversarial prompting, policy evasion probing, and severity classification.",
    live: false,
    keywords: ["red team", "red-team", "adversarial", "safety", "policy"],
  },
  {
    id: "mos",
    kind: "skill",
    name: "Speech & MOS QA",
    code: "SKL-MOS",
    shortCode: "MOS",
    enamel: "#22d3ee",
    enamelDark: "#0891b2",
    summary:
      "Mean Opinion Score rating, prosody evaluation, and naturalness audits.",
    live: true,
    keywords: ["mos", "speech", "audio", "tts", "voice", "prosody"],
  },
  {
    id: "transcription",
    kind: "skill",
    name: "Transcription",
    code: "SKL-TRN",
    shortCode: "TRN",
    enamel: "#60a5fa",
    enamelDark: "#2563eb",
    summary:
      "Time-aligned verbatim transcripts, diarization, and code-switching tags.",
    live: true,
    keywords: ["transcrib", "transcript", "diarization", "caption", "subtitle"],
  },
  {
    id: "vision",
    kind: "skill",
    name: "Vision & Frame QA",
    code: "SKL-VIS",
    shortCode: "VIS",
    enamel: "#a78bfa",
    enamelDark: "#7c3aed",
    summary:
      "Frame-accurate action labeling, OCR verification, and visual grounding.",
    live: true,
    keywords: ["vision", "ocr", "vlm", "image", "video", "frame", "multimodal"],
  },
  {
    id: "code",
    kind: "skill",
    name: "Code & STEM Eval",
    code: "SKL-CODE",
    shortCode: "CODE",
    enamel: "#38bdf8",
    enamelDark: "#0284c7",
    summary:
      "Correctness checking, debugging traces, and algorithmic rubric scoring.",
    live: false,
    keywords: ["code", "coding", "stem", "software", "python", "typescript", "sql", "engineer"],
  },
  {
    id: "prompt",
    kind: "skill",
    name: "Prompt Engineering",
    code: "SKL-PRM",
    shortCode: "PRM",
    enamel: "#fbbf24",
    enamelDark: "#d97706",
    summary:
      "Multi-turn adversarial and edge-case prompt authoring across modalities.",
    live: false,
    keywords: ["prompt", "writing", "editorial", "author"],
  },
  {
    id: "sea",
    kind: "skill",
    name: "SEA Localization",
    code: "SKL-SEA",
    shortCode: "SEA",
    enamel: "#2dd4bf",
    enamelDark: "#0d9488",
    summary:
      "Tagalog, Taglish, Cebuano, and regional nuance evaluation.",
    live: true,
    keywords: ["tagalog", "taglish", "filipino", "cebuano", "localization", "translation", "linguist", "bilingual", "multilingual"],
  },
  {
    id: "qa",
    kind: "skill",
    name: "Adjudication & QA",
    code: "SKL-QA",
    shortCode: "QA",
    enamel: "#34d399",
    enamelDark: "#059669",
    summary:
      "Inter-annotator disagreement resolution and gold-set quality review.",
    live: true,
    keywords: ["qa", "quality", "adjudic", "audit", "review", "iaa", "lead"],
  },
];

export const DOMAIN_BADGES: readonly BadgeDefinition[] = [
  {
    id: "medical",
    kind: "domain",
    name: "Medical & Clinical",
    code: "MED-2026",
    shortCode: "MED",
    enamel: "#fb7185",
    enamelDark: "#e11d48",
    summary:
      "Clinical note hallucination checks, dosage safety severity, and evidence citations.",
    live: true,
    calibrationDomain: "medical_clinical",
    creds: "PRC MD, RN, PT, RPh",
    keywords: ["medical", "clinical", "health", "nurse", "doctor", "pharma", "md", "rn"],
  },
  {
    id: "legal",
    kind: "domain",
    name: "Legal & Compliance",
    code: "LEG-2026",
    shortCode: "LEG",
    enamel: "#fbbf24",
    enamelDark: "#d97706",
    summary:
      "Contract QA, statutory compliance audits, and citation provenance checks.",
    live: true,
    calibrationDomain: "legal_compliance",
    creds: "Bar-Admitted Attorney, Juris",
    keywords: ["legal", "law", "attorney", "compliance", "contract", "jd", "bar"],
  },
  {
    id: "vlm",
    kind: "domain",
    name: "VLM & Multimodal",
    code: "VLM-2026",
    shortCode: "VLM",
    enamel: "#818cf8",
    enamelDark: "#4f46e5",
    summary:
      "Document OCR grounding, chart reasoning, and multimodal failure taxonomy.",
    live: true,
    calibrationDomain: "vlm_multimodal",
    creds: "Multimodal QA Lead, OCR Analyst",
    keywords: ["vlm", "multimodal", "ocr", "document", "chart", "vision"],
  },
  {
    id: "speech_vla",
    kind: "domain",
    name: "Speech & VLA",
    code: "SPV-2026",
    shortCode: "SPV",
    enamel: "#22d3ee",
    enamelDark: "#0891b2",
    summary:
      "Spoken dialogue QA, native code-switching, and vision-language-action audits.",
    live: true,
    calibrationDomain: "speech_vla",
    creds: "Linguist, Taglish & VLA Specialist",
    keywords: ["speech", "vla", "voice", "taglish", "linguist", "audio"],
  },
  {
    id: "finance",
    kind: "domain",
    name: "Finance & Accounting",
    code: "FIN-2026",
    shortCode: "FIN",
    enamel: "#34d399",
    enamelDark: "#059669",
    summary:
      "Financial statement verification, GAAP reasoning, and risk modeling audits.",
    live: false,
    creds: "CPA, CFA, Economist",
    keywords: ["finance", "accounting", "cpa", "cfa", "econom", "audit", "tax"],
  },
  {
    id: "swe",
    kind: "domain",
    name: "Software & CS",
    code: "SWE-2026",
    shortCode: "SWE",
    enamel: "#38bdf8",
    enamelDark: "#0284c7",
    summary:
      "Repository-scale code evaluation, architecture reviews, and test synthesis.",
    live: false,
    creds: "Systems, ML & Full-Stack Engineer",
    keywords: ["software", "computer science", "developer", "engineering", "full-stack", "ml", "tech"],
  },
  {
    id: "music",
    kind: "domain",
    name: "Music & Audio AI",
    code: "MUS-2026",
    shortCode: "MUS",
    enamel: "#c084fc",
    enamelDark: "#9333ea",
    summary:
      "Lyrical, harmonic, mixing, and generative music quality adjudication.",
    live: false,
    creds: "Musicologist, Audio Engineer",
    keywords: ["music", "song", "lyric", "composer", "creative", "audio"],
  },
  {
    id: "robotics",
    kind: "domain",
    name: "Robotics & Embodied",
    code: "ROB-2026",
    shortCode: "ROB",
    enamel: "#fb923c",
    enamelDark: "#ea580c",
    summary:
      "Egocentric video labeling, manipulation trajectories, and safety states.",
    live: false,
    creds: "Robotics, Sensor & Egocentric QA",
    keywords: ["robot", "egocentric", "embodied", "sensor", "trajectory", "lidar"],
  },
  {
    id: "sciences",
    kind: "domain",
    name: "Natural Sciences",
    code: "SCI-2026",
    shortCode: "SCI",
    enamel: "#2dd4bf",
    enamelDark: "#0d9488",
    summary:
      "Experimental protocol checks, lab data synthesis, and scientific citations.",
    live: false,
    creds: "Biology, Chemistry, Physics PhD/MS",
    keywords: ["biology", "chemistry", "physics", "science", "life science"],
  },
  {
    id: "math",
    kind: "domain",
    name: "Math & Statistics",
    code: "MTH-2026",
    shortCode: "MTH",
    enamel: "#60a5fa",
    enamelDark: "#2563eb",
    summary:
      "Stepwise formal proof auditing, statistical validity, and numeric verification.",
    live: false,
    creds: "Quantitative & Proof Specialist",
    keywords: ["math", "statistic", "quant", "proof", "data science"],
  },
  {
    id: "education",
    kind: "domain",
    name: "Education & Research",
    code: "EDU-2026",
    shortCode: "EDU",
    enamel: "#fbbf24",
    enamelDark: "#d97706",
    summary:
      "Pedagogical rubric design, curriculum accuracy, and academic citation review.",
    live: false,
    creds: "Faculty & Curriculum Reviewer",
    keywords: ["education", "teacher", "faculty", "academic", "curriculum", "research"],
  },
  {
    id: "cyber",
    kind: "domain",
    name: "Cybersecurity",
    code: "SEC-2026",
    shortCode: "SEC",
    enamel: "#38bdf8",
    enamelDark: "#0284c7",
    summary:
      "Vulnerability triage, secure coding benchmarks, and exploit containment QA.",
    live: false,
    creds: "AppSec & Threat Researcher",
    keywords: ["cyber", "security", "appsec", "infosec", "threat"],
  },
];

const CALIBRATION_DOMAIN_TO_BADGE: Record<CalibrationDomain, DomainBadgeId> = {
  medical_clinical: "medical",
  legal_compliance: "legal",
  vlm_multimodal: "vlm",
  speech_vla: "speech_vla",
};

const SEA_LANGUAGE_RE =
  /\b(tagalog|taglish|filipino|cebuano|bisaya|ilocano|hiligaynon|waray|bikol|bahasa|indonesian|malay|vietnamese|thai|khmer|lao|burmese|myanmar)\b/i;

export function mapCalibrationDomainToBadgeId(
  domain: CalibrationDomain,
): DomainBadgeId {
  return CALIBRATION_DOMAIN_TO_BADGE[domain];
}

export function qualityTierToBadgeTier(
  tier: QualityTier | null | undefined,
): BadgeTier {
  if (!tier || tier === "applicant") return "locked";
  return tier;
}

export function getBadgeDefinition(
  kind: BadgeKind,
  id: BadgeId,
): BadgeDefinition {
  const list = kind === "skill" ? SKILL_BADGES : DOMAIN_BADGES;
  const found = list.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Unknown ${kind} badge id: ${id}`);
  }
  return found;
}

function matchesDeclared(def: BadgeDefinition, corpus: string): boolean {
  if (!corpus) return false;
  return def.keywords.some((kw) => corpus.includes(kw));
}

export function resolveApplicantBadges(input: ApplicantBadgeInput): {
  earned: ResolvedBadge[];
  available: ResolvedBadge[];
  all: ResolvedBadge[];
  primaryBadge: ResolvedBadge;
} {
  const sp = input.specialistProfile;
  const passedSet = new Set<CalibrationDomain>(input.passedCalibrationDomains);
  const corpus = [
    ...input.skills,
    ...input.languages,
    ...input.interestedRoles,
    ...input.expertisePaths,
  ]
    .join(" ")
    .toLowerCase();
  const hasSeaLanguage = input.languages.some((lang) =>
    SEA_LANGUAGE_RE.test(lang),
  );
  const spBadgeTier = qualityTierToBadgeTier(sp?.qualityTier);

  const domains: ResolvedBadge[] = DOMAIN_BADGES.map((def) => {
    let tier: BadgeTier = "locked";
    let proofLabel = "Complete calibration or credential review to earn.";

    if (
      def.calibrationDomain &&
      sp?.primaryDomain === def.calibrationDomain &&
      spBadgeTier !== "locked"
    ) {
      tier = spBadgeTier;
      const parts = [BADGE_TIERS[tier].label];
      if (sp.calibrationScore != null) {
        parts.push(`Calibration ${sp.calibrationScore}/100`);
      }
      if (sp.credentialVerified) parts.push("Credential verified");
      if (sp.ndaSigned) parts.push("NDA signed");
      proofLabel = parts.join(" · ");
    } else if (def.calibrationDomain && passedSet.has(def.calibrationDomain)) {
      tier = "calibrated";
      proofLabel = "Passed ACES domain calibration exam.";
    }

    const earned = tier !== "locked";
    return {
      ...def,
      tier,
      earned,
      declared: matchesDeclared(def, corpus),
      proofLabel,
      actionHref: def.calibrationDomain
        ? `/calibration?domain=${def.calibrationDomain}`
        : "/careers/expertise",
      actionLabel: def.calibrationDomain
        ? earned
          ? "View calibration"
          : "Take calibration exam"
        : "Add domain expertise",
      fullReload: false,
    };
  });

  const skills: ResolvedBadge[] = SKILL_BADGES.map((def) => {
    let tier: BadgeTier = "locked";
    let proofLabel = "Verified through ACES assessments or QA review.";
    let actionHref = "/careers/expertise";
    let actionLabel = "Update expertise";
    let fullReload = false;

    switch (def.id) {
      case "qa": {
        if (
          spBadgeTier === "verified_specialist" ||
          spBadgeTier === "senior_adjudicator"
        ) {
          tier = spBadgeTier;
          proofLabel =
            sp?.iaaScore != null
              ? `${BADGE_TIERS[tier].label} · IAA ${sp.iaaScore}%`
              : `${BADGE_TIERS[tier].label} reviewer standing`;
        } else if (sp?.iaaScore != null && sp.iaaScore >= 90) {
          tier = "calibrated";
          proofLabel = `IAA agreement ${sp.iaaScore}% on calibrated tasks.`;
        }
        actionHref = "/calibration";
        actionLabel = earnedLabel(tier, "Open assessments");
        break;
      }
      case "mos":
      case "transcription": {
        if (
          input.approvedVoiceVerification ||
          passedSet.has("speech_vla")
        ) {
          tier =
            sp?.primaryDomain === "speech_vla" && spBadgeTier !== "locked"
              ? spBadgeTier
              : "calibrated";
          proofLabel = input.approvedVoiceVerification
            ? "Approved ACES voice & audio verification."
            : "Passed Speech & VLA domain calibration.";
        }
        actionHref = "/careers/verification";
        actionLabel =
          tier === "locked" ? "Start voice verification" : "View verification";
        fullReload = true;
        break;
      }
      case "sea": {
        if (
          input.passedLinguistAssessment ||
          (passedSet.has("speech_vla") && hasSeaLanguage)
        ) {
          tier =
            sp?.primaryDomain === "speech_vla" && spBadgeTier !== "locked"
              ? spBadgeTier
              : "calibrated";
          proofLabel = input.passedLinguistAssessment
            ? "Passed ACES language proficiency assessment."
            : "Passed Speech & VLA calibration with SEA language profile.";
        }
        actionHref = "/careers/languages";
        actionLabel =
          tier === "locked" ? "Open language profile" : "View languages";
        fullReload = true;
        break;
      }
      case "vision": {
        if (passedSet.has("vlm_multimodal")) {
          tier =
            sp?.primaryDomain === "vlm_multimodal" && spBadgeTier !== "locked"
              ? spBadgeTier
              : "calibrated";
          proofLabel = "Passed VLM & Multimodal domain calibration.";
        }
        actionHref = "/calibration?domain=vlm_multimodal";
        actionLabel =
          tier === "locked" ? "Take VLM exam" : "View VLM calibration";
        break;
      }
      case "rlhf":
      case "annotation": {
        if (
          passedSet.size > 0 &&
          (input.talentCardVerified || spBadgeTier !== "locked")
        ) {
          tier = spBadgeTier !== "locked" ? spBadgeTier : "calibrated";
          proofLabel = input.talentCardVerified
            ? "Verified talent profile + passed calibration."
            : "Active calibrated specialist standing.";
        }
        actionHref = "/calibration";
        actionLabel = earnedLabel(tier, "Take calibration exam");
        break;
      }
      default: {
        actionHref = "/careers/expertise";
        actionLabel = "Add to expertise";
        proofLabel = "Assessment track coming soon — declare in your expertise profile.";
        break;
      }
    }

    const earned = tier !== "locked";
    return {
      ...def,
      tier,
      earned,
      declared: matchesDeclared(def, corpus),
      proofLabel,
      actionHref,
      actionLabel,
      fullReload,
    };
  });

  const all = [...domains, ...skills];
  const earned = all
    .filter((b) => b.earned)
    .sort((a, b) => BADGE_TIERS[b.tier].rank - BADGE_TIERS[a.tier].rank);
  const available = all.filter((b) => !b.earned);

  const primaryDomainId = sp
    ? mapCalibrationDomainToBadgeId(sp.primaryDomain)
    : null;
  const earnedDomains = domains
    .filter((b) => b.earned)
    .sort((a, b) => {
      const rankDiff = BADGE_TIERS[b.tier].rank - BADGE_TIERS[a.tier].rank;
      if (rankDiff !== 0) return rankDiff;
      if (a.id === primaryDomainId) return -1;
      if (b.id === primaryDomainId) return 1;
      return 0;
    });
  const earnedSkills = skills
    .filter((b) => b.earned)
    .sort((a, b) => BADGE_TIERS[b.tier].rank - BADGE_TIERS[a.tier].rank);

  const primaryBadge =
    earnedDomains[0] ??
    earnedSkills[0] ??
    domains.find((d) => d.id === (primaryDomainId ?? "medical")) ??
    domains[0];

  return { earned, available, all, primaryBadge };
}

function earnedLabel(tier: BadgeTier, fallback: string) {
  return tier === "locked" ? fallback : "View calibration";
}

export function computeProfileReadiness(
  input: ProfileReadinessInput,
): ProfileReadiness {
  const items: ReadinessItem[] = [];

  if (input.hasProfilePhoto !== undefined) {
    items.push({
      id: "profile_photo",
      label: "Profile photo",
      detail: "Required before assessments & verification",
      complete: Boolean(input.hasProfilePhoto),
      href: "#profile-photo",
      actionLabel: "Upload photo",
    });
  }

  items.push({
    id: "contact_schedule",
    label: "Contact & schedule",
    detail: "Name, time zone, and weekly hours",
    complete: Boolean(
      input.name.trim() &&
        input.timeZone.trim() &&
        (input.availableHoursPerWeek ?? 0) > 0,
    ),
    href: "#profile-details",
    actionLabel: "Complete details",
  });

  if (input.emailVerificationEnabled) {
    items.push({
      id: "email_verified",
      label: "Email verified",
      detail: "Required for talent-bench eligibility",
      complete: Boolean(input.emailVerified),
      href: "#profile-details",
      actionLabel: "Verify email",
    });
  }

  items.push(
    {
      id: "resume",
      label: "Résumé on file",
      detail: input.resumeName ? input.resumeName : "Upload PDF or DOCX résumé",
      complete: Boolean(input.resumeName),
      href: "#profile-resume",
      actionLabel: "Upload résumé",
    },
    {
      id: "skills_languages",
      label: "Skills & languages",
      detail: "Add at least one skill and language",
      complete: input.skills.length > 0 && input.languages.length > 0,
      href: "#profile-details",
      actionLabel: "Add tags",
    },
    {
      id: "expertise",
      label: "Expertise profile",
      detail: "Specialties, credentials, and samples",
      complete: input.hasTalentCard,
      href: "/careers/expertise",
      actionLabel: "Open expertise",
    },
    {
      id: "calibration",
      label: "Domain calibration",
      detail: "Pass an exam (≥ 80) to earn a live seal",
      complete:
        input.passedCalibrationCount > 0 ||
        (input.qualityTier != null && input.qualityTier !== "applicant"),
      href: "/calibration",
      actionLabel: "Take assessment",
    },
    {
      id: "talent_pool",
      label: "Talent-pool consent",
      detail: "Opt in for matching & project invites",
      complete: input.talentPoolOptedIn,
      href: "#talent-pool-consent",
      actionLabel: "Review consent",
    },
  );

  const completedCount = items.filter((item) => item.complete).length;
  const totalCount = items.length;
  const percent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const nextStep = items.find((item) => !item.complete) ?? null;

  return { percent, completedCount, totalCount, nextStep, items };
}
