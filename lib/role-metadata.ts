import { examNames, pathways, type FormSpec } from "./intake";
import { formatRoleLabel } from "./role-display";

export type OpportunityCategory =
  | "supplier"
  | "audition"
  | "talent_pool"
  | "hiring_now"
  | "open_role";

export interface OpportunityClassification {
  category: OpportunityCategory;
  label: string;
  isSupplier: boolean;
}

export interface JobTextFields {
  title?: string | null;
  department?: string | null;
  roleType?: string | null;
  summary?: string | null;
  description?: string | null;
  requirements?: string | null;
  location?: string | null;
  remote?: boolean;
  isUrgent?: boolean;
  opportunityType?: string | null;
  payUnit?: string | null;
  paySummaryNote?: string | null;
  eligibleCountry?: string | null;
  languagesText?: string | null;
  intakeForm?: FormSpec | null;
}

export interface RateFields {
  hourlyRatePhpCents: number | null;
  hourlyRatePhpMaxCents?: number | null;
  hourlyRateUsdCents: number | null;
  hourlyRateUsdMaxCents?: number | null;
}

export interface CompensationSummary {
  primary: string | null;
  secondary: string | null;
  fallback: string | null;
  basis: "hourly" | "project" | "pending";
  hasHourlyRate: boolean;
}

export interface MaterialCondition {
  label: string;
  detail: string;
  kind:
    | "audition"
    | "rights"
    | "partner"
    | "location"
    | "equipment"
    | "assessment"
    | "deadline"
    | "resume";
}

const SUPPLIER_PATTERN =
  /\b(supplier|rights\s*holders?|licensing|data\s*partners?|content\s*partners?|dataset\s*partners?|for\s+organizations|institutional\s+partners?|b2b)\b/i;

const AUDITION_PATTERN =
  /\b(audition|voice\s*test|casting|sample\s*screening)\b/i;

const TALENT_POOL_PATTERN =
  /\b(future\s+project|project\s+pool|talent\s+pool|expression\s+of\s+interest|pipeline|waitlist|upcoming\s+project|roster)\b/i;

const HIRING_NOW_PATTERN =
  /\b(hiring\s+now|immediate\s+start|urgent\s+hiring)\b/i;

export const CANONICAL_LANGUAGES = [
  "English",
  "Tagalog",
  "Filipino",
  "Cebuano",
  "Bisaya",
  "Ilocano",
  "Hiligaynon",
  "Spanish",
  "Japanese",
  "Korean",
  "Mandarin",
  "Chinese",
  "Cantonese",
  "Vietnamese",
  "Thai",
  "Indonesian",
  "Malay",
  "Hindi",
  "Arabic",
  "French",
  "German",
  "Portuguese",
  "Italian",
  "Taglish",
] as const;

const LANGUAGE_LOOKUP = new Map<string, string>(
  CANONICAL_LANGUAGES.map((lang) => [lang.toLowerCase(), lang]),
);

const LANGUAGE_WORDS_PATTERN = new RegExp(
  `\\b(?:${CANONICAL_LANGUAGES.join("|")})\\b`,
  "gi",
);

function joinFields(parts: Array<string | null | undefined>) {
  return parts
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(" \n ");
}

export function isSupplierOpportunity(job: JobTextFields): boolean {
  if (job.opportunityType === "supplier_inquiry") return true;
  if (
    job.opportunityType === "hiring_now" ||
    job.opportunityType === "future_project_pool" ||
    job.opportunityType === "audition"
  ) {
    return false;
  }
  const haystack = joinFields([
    job.title,
    job.roleType,
    job.department,
    job.summary,
  ]);
  return SUPPLIER_PATTERN.test(haystack);
}

export function classifyOpportunity(
  job: JobTextFields,
): OpportunityClassification {
  if (job.opportunityType === "supplier_inquiry") {
    return {
      category: "supplier",
      label: "Supplier inquiry",
      isSupplier: true,
    };
  }
  if (job.opportunityType === "audition") {
    return {
      category: "audition",
      label: "Audition",
      isSupplier: false,
    };
  }
  if (job.opportunityType === "future_project_pool") {
    return {
      category: "talent_pool",
      label: "Future project pool",
      isSupplier: false,
    };
  }
  if (job.opportunityType === "hiring_now") {
    return {
      category: "hiring_now",
      label: "Hiring now",
      isSupplier: false,
    };
  }

  const supplier = isSupplierOpportunity(job);
  if (supplier) {
    return {
      category: "supplier",
      label: "Supplier inquiry",
      isSupplier: true,
    };
  }

  const haystack = joinFields([
    job.title,
    job.roleType,
    job.department,
    job.summary,
    job.description,
  ]);

  if (AUDITION_PATTERN.test(haystack)) {
    return {
      category: "audition",
      label: "Audition",
      isSupplier: false,
    };
  }

  if (TALENT_POOL_PATTERN.test(haystack)) {
    return {
      category: "talent_pool",
      label: "Future project pool",
      isSupplier: false,
    };
  }

  // Never infer immediate hiring from isActive alone.
  if (job.isUrgent || HIRING_NOW_PATTERN.test(haystack)) {
    return {
      category: "hiring_now",
      label: "Hiring now",
      isSupplier: false,
    };
  }

  const fallback =
    job.roleType?.trim() || job.department?.trim() || "Open opportunity";
  return {
    category: "open_role",
    label: formatRoleLabel(fallback),
    isSupplier: false,
  };
}

function formatAmount(cents: number) {
  return (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function formatRangeWithSymbol(
  symbol: string,
  minCents: number | null,
  maxCents?: number | null,
) {
  if (minCents === null) return null;
  if (maxCents != null && maxCents > minCents) {
    return `${symbol}${formatAmount(minCents)}–${symbol}${formatAmount(maxCents)}/hr`;
  }
  return `${symbol}${formatAmount(minCents)}/hr`;
}

const CURRENCY_UNIT_PATTERN =
  /(?:PHP|₱|USD|\$)\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*[–-]\s*(?:PHP|₱|USD|\$)?\s*\d[\d,]*(?:\.\d{1,2})?)?\s*(?:per\s+(?:accepted\s+recording|finished\s+audio\s+hour|audio\s+hour|video\s+hour|task|recording|session|word|project|month|hour)|\/\s*(?:recording|audio\s*hr|task|session|project|mo))/i;

const UNIT_BASIS_PATTERN =
  /\b(?:paid\s+|compensated\s+|rate\s+is\s+)?(per\s+(?:accepted\s+recording|finished\s+audio\s+hour|audio\s+hour|video\s+hour|task|recording|session|word|project|month))\b/i;

const COMPACT_CURRENCY_PATTERN = /(?:PHP|₱|USD|\$)\s*\d/i;

function isCompactRateHeadline(text: string): boolean {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return false;
  // Mid-sentence period/exclamation/question marks indicate prose rather than a rate label.
  if (/[.!?]\s+\S/.test(normalized)) return false;
  const wordCount = normalized.split(" ").length;
  if (COMPACT_CURRENCY_PATTERN.test(normalized)) {
    return normalized.length <= 54 && wordCount <= 8;
  }
  return normalized.length <= 44 && wordCount <= 6;
}

export function formatCompensationSummary(
  job: RateFields & JobTextFields,
): CompensationSummary {
  const phpRate = formatRangeWithSymbol(
    "₱",
    job.hourlyRatePhpCents,
    job.hourlyRatePhpMaxCents,
  );
  const usdRate = formatRangeWithSymbol(
    "$",
    job.hourlyRateUsdCents,
    job.hourlyRateUsdMaxCents,
  );

  if (phpRate || usdRate) {
    return {
      primary: phpRate ?? usdRate,
      secondary: phpRate && usdRate ? usdRate : null,
      fallback: null,
      basis: "hourly",
      hasHourlyRate: true,
    };
  }

  const explicitNote = job.paySummaryNote?.trim();
  const explicitUnitLabels: Record<string, string> = {
    per_accepted_recording: "Paid per accepted recording",
    per_audio_hour: "Paid per finished audio hour",
    per_video_hour: "Paid per video hour",
    per_task: "Paid per task",
    per_project: "Paid per project",
    per_month: "Paid monthly",
  };
  if (job.payUnit === "pending") {
    return {
      primary: null,
      secondary: null,
      fallback:
        explicitNote ||
        (isSupplierOpportunity(job)
          ? "Licensing terms are discussed upon inquiry."
          : "Payment terms are shared before you accept an assignment."),
      basis: "pending",
      hasHourlyRate: false,
    };
  }
  const hasExplicitUnit = Boolean(
    job.payUnit && Object.hasOwn(explicitUnitLabels, job.payUnit),
  );
  const compactNote = explicitNote ? isCompactRateHeadline(explicitNote) : false;

  if (explicitNote && compactNote) {
    return {
      primary: explicitNote,
      secondary: null,
      fallback: null,
      basis: "project",
      hasHourlyRate: false,
    };
  }
  if (hasExplicitUnit && job.payUnit) {
    return {
      primary: explicitUnitLabels[job.payUnit],
      secondary: null,
      fallback:
        explicitNote || "Exact rate is shared before you accept an assignment.",
      basis: "project",
      hasHourlyRate: false,
    };
  }
  if (explicitNote) {
    return {
      primary: null,
      secondary: null,
      fallback: explicitNote,
      basis: "pending",
      hasHourlyRate: false,
    };
  }

  const text = joinFields([job.summary, job.description, job.requirements]);
  const currencyMatch = text.match(CURRENCY_UNIT_PATTERN);
  if (currencyMatch) {
    return {
      primary: currencyMatch[0].replace(/\s+/g, " ").trim(),
      secondary: null,
      fallback: null,
      basis: "project",
      hasHourlyRate: false,
    };
  }

  const basisMatch = text.match(UNIT_BASIS_PATTERN);
  if (basisMatch) {
    const unit = basisMatch[1].replace(/\s+/g, " ").trim();
    return {
      primary: `Paid ${unit.toLowerCase()}`,
      secondary: null,
      fallback: "Exact rate is shared before you accept an assignment.",
      basis: "project",
      hasHourlyRate: false,
    };
  }

  if (isSupplierOpportunity(job)) {
    return {
      primary: null,
      secondary: null,
      fallback: "Licensing terms are discussed upon inquiry.",
      basis: "pending",
      hasHourlyRate: false,
    };
  }

  return {
    primary: null,
    secondary: null,
    fallback: "Payment terms are shared before you accept an assignment.",
    basis: "pending",
    hasHourlyRate: false,
  };
}

function addLanguageToken(result: Set<string>, raw: string) {
  const cleaned = raw.trim().replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "");
  if (!cleaned) return;
  const canonical = LANGUAGE_LOOKUP.get(cleaned.toLowerCase());
  if (canonical) {
    result.add(canonical);
    return;
  }
  const matches = cleaned.match(LANGUAGE_WORDS_PATTERN);
  if (matches) {
    for (const match of matches) {
      const found = LANGUAGE_LOOKUP.get(match.toLowerCase());
      if (found) result.add(found);
    }
  }
}

const NON_LANGUAGE_TOKEN_PATTERN =
  /^(?:all\s+languages?|all\s+dialects?|dialects?|accents?|multilingual|various|multiple|any|all|regional\s+dialects?)$/i;

const GLOBAL_SYNONYM_PATTERN =
  /^(?:global|worldwide|anywhere|international)(?:(?:\s+|(?:\s*[&/,]\s*))(?:global|worldwide|anywhere|international))*$/i;

export function extractLanguages(job: JobTextFields): string[] {
  const found = new Set<string>();

  if (job.languagesText?.trim()) {
    const tokens = job.languagesText.split(/[,/&;·]|\band\b/i);
    for (const raw of tokens) {
      const cleaned = raw.trim();
      if (!cleaned || NON_LANGUAGE_TOKEN_PATTERN.test(cleaned)) continue;
      const canonical = LANGUAGE_LOOKUP.get(cleaned.toLowerCase());
      found.add(canonical ?? cleaned);
    }
    if (found.size > 0) return [...found];
  }

  if (job.intakeForm?.language) {
    const tokens = job.intakeForm.language.split(/[,/&;·]|\band\b/i);
    for (const token of tokens) {
      addLanguageToken(found, token);
    }
  }

  for (const field of [job.location, job.title, job.summary]) {
    if (!field) continue;
    const matches = field.match(LANGUAGE_WORDS_PATTERN);
    if (matches) {
      for (const match of matches) {
        const canonical = LANGUAGE_LOOKUP.get(match.toLowerCase());
        if (canonical) found.add(canonical);
      }
    }
  }

  return [...found];
}

export function formatLanguagesSummary(
  job: JobTextFields,
  maxVisible = 4,
): string | null {
  const raw = [job.languagesText, job.intakeForm?.language]
    .filter(Boolean)
    .join(" ");
  if (/\ball\s+languages\b/i.test(raw)) {
    return /\bdialects?\b/i.test(raw)
      ? "All languages & dialects"
      : "All languages";
  }
  const languages = extractLanguages(job);
  if (!languages.length) return null;
  if (languages.length <= maxVisible) return languages.join(", ");
  return `${languages.slice(0, maxVisible).join(", ")} +${languages.length - maxVisible} more`;
}

function cleanCountryCandidate(raw: string): string {
  let cleaned = raw
    .replace(/\bhome\s+with\s+equipment\s+coordination\b/gi,"")
    .replace(/\(\s*remote\s*\)/gi, "")
    .replace(/\bremote\b/gi, "")
    .replace(LANGUAGE_WORDS_PATTERN, "")
    .replace(/\b(speakers?|fluent|native|bilingual|languages?|dialects?|only|based)\b/gi, "")
    .replace(/\(\s*[·/|,;&–—-]*\s*\)/g, "")
    .replace(
      /\bsoutheast(?:\s*[/&·,]\s*|\s+(?:and|or)\s+|\s+)east\s+asia(?:n)?\b/gi,
      "Southeast & East Asia",
    )
    .replace(/\s*\/\s*/g, " & ")
    .replace(/[·|,;()–—-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip dangling leading/trailing connectors left behind after removing language/remote tokens.
  let previous = "";
  while (cleaned !== previous) {
    previous = cleaned;
    cleaned = cleaned
      .replace(/^(?:and|or|in|&)\b\s*/i, "")
      .replace(/\s*(?:\b(?:and|or|in)|&)\s*$/i, "")
      .replace(/\s*&\s*&\s*/g, " & ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // A language variety is not a country of residence.
  if (/^(?:american|south african|australian|canadian|british)$/i.test(cleaned) && /english/i.test(raw)) return "";
  return /^(ph|philippines)$/i.test(cleaned) ? "Philippines" : cleaned;
}

export function extractEligibleCountry(job: JobTextFields): string {
  if (job.eligibleCountry?.trim()) {
    const cleanedExplicit = cleanCountryCandidate(job.eligibleCountry.trim());
    if (GLOBAL_SYNONYM_PATTERN.test(cleanedExplicit)) return "Global";
    return cleanedExplicit || (job.remote ? "Remote" : "");
  }
  const locCleaned = cleanCountryCandidate(job.location ?? "");
  if (locCleaned) {
    if (GLOBAL_SYNONYM_PATTERN.test(locCleaned)) {
      return "Global";
    }
    if (
      /^(philippines|ph|manila|metro manila|quezon city|cebu|davao)$/i.test(
        locCleaned,
      )
    ) {
      return "Philippines";
    }
    if (/^(us|usa|united states)$/i.test(locCleaned)) {
      return "United States";
    }
    if (/^(uk|united kingdom)$/i.test(locCleaned)) {
      return "United Kingdom";
    }
    return locCleaned;
  }

  if (job.intakeForm?.eligibility) {
    const elig = job.intakeForm.eligibility;
    if (/\bphilippines\b|\bph\b/i.test(elig)) return "Philippines";
    if (/\bunited states\b|\busa\b/i.test(elig)) return "United States";
    if (/\bunited kingdom\b|\buk\b/i.test(elig)) return "United Kingdom";
    if (/\bglobal|worldwide|anywhere\b/i.test(elig)) return "Global";
  }

  if (job.remote) return "Remote";
  return "";
}

export function formatCleanLocation(
  location: string,
  remote: boolean,
): string {
  const cleaned = cleanCountryCandidate(location);
  const base = cleaned || (/english/i.test(location) ? "" : location.replace(/\(\s*remote\s*\)/gi, "").trim());

  if (!base) {
    return remote ? "Remote" : "Location to be confirmed";
  }

  const normalizedBase = GLOBAL_SYNONYM_PATTERN.test(base)
    ? "Global"
    : /^(philippines|ph)$/i.test(base)
      ? "Philippines"
      : /^(us|usa|united states)$/i.test(base)
        ? "United States"
        : base;

  if (remote && !/\bremote\b/i.test(normalizedBase)) {
    return `${normalizedBase} · Remote`;
  }
  return normalizedBase;
}

export function extractWorkType(job: JobTextFields): string {
  if (job.intakeForm?.path && Object.hasOwn(pathways, job.intakeForm.path)) {
    return pathways[job.intakeForm.path][0];
  }
  const source = job.roleType?.trim() || job.department?.trim() || "General";
  return formatRoleLabel(source);
}

export function oneSentenceSummary(
  summary: string | null | undefined,
  maxLength = 160,
): string {
  const normalized = (summary ?? "").replace(/\s+/g, " ").trim();
  if (!normalized) return "";

  const sentenceMatch = normalized.match(/^[^.!?]+[.!?]/);
  const sentence = sentenceMatch ? sentenceMatch[0].trim() : normalized;

  if (sentence.length <= maxLength) {
    return sentence;
  }

  const truncated = sentence.slice(0, maxLength - 1);
  const lastSpace = truncated.lastIndexOf(" ");
  const cleanCut = lastSpace > 40 ? truncated.slice(0, lastSpace) : truncated;
  return `${cleanCut.trimEnd()}…`;
}

export function extractMaterialConditions(
  job: JobTextFields,
): MaterialCondition[] {
  const conditions: MaterialCondition[] = [];
  const spec = job.intakeForm ?? null;
  const text = joinFields([job.summary, job.description, job.requirements]);

  // 1. Unpaid audition / sample test
  if (/\bunpaid\s+(audition|sample|test|trial|screening)\b/i.test(text)) {
    conditions.push({
      kind: "audition",
      label: "Unpaid audition",
      detail:
        "This opportunity includes an unpaid audition or sample check before any paid work is assigned.",
    });
  }

  // 2. Recording / voice / licensing rights or NDA
  if (
    /\b(recording\s+rights|voice\s+rights|licensing\s+rights|ai\s+training\s+rights|model\s+training\s+rights|rights\s+grant|usage\s+rights|release\s+form|consent\s+to\s+record)\b/i.test(
      text,
    )
  ) {
    conditions.push({
      kind: "rights",
      label: "Recording & usage rights",
      detail:
        "Submitted recordings or datasets may be licensed for AI training under project terms reviewed before submission.",
    });
  } else if (/\b(nda|non[-\s]?disclosure)\b/i.test(text)) {
    conditions.push({
      kind: "rights",
      label: "Confidentiality (NDA)",
      detail: "Project work requires signing a non-disclosure agreement.",
    });
  }

  // 3. Two-person / partner recording requirement
  if (
    /\b(two[-\s]?person|2[-\s]?person|conversation\s+partner|recording\s+partner|pair\s+recording|with\s+a\s+partner|two\s+speakers)\b/i.test(
      text,
    )
  ) {
    conditions.push({
      kind: "partner",
      label: "Two-person requirement",
      detail:
        "Participation requires two people or a conversation partner as described in the role details.",
    });
  }

  // 4. Location / country eligibility restrictions
  const eligibleCountry = extractEligibleCountry(job);
  if (spec?.eligibility?.trim()) {
    conditions.push({
      kind: "location",
      label: "Eligibility",
      detail: spec.eligibility.trim(),
    });
  } else if (
    eligibleCountry &&
    eligibleCountry !== "Global" &&
    eligibleCountry !== "Remote"
  ) {
    conditions.push({
      kind: "location",
      label: "Location requirement",
      detail: `Applicants must be eligible to work from ${eligibleCountry}.`,
    });
  }

  // 5. Equipment / recording environment needs
  if (spec?.equipment?.trim()) {
    conditions.push({
      kind: "equipment",
      label: "Equipment needed",
      detail: spec.equipment.trim(),
    });
  } else if (
    /\b(microphone|usb\s+mic|headset|headphones|quiet\s+room|quiet\s+space|studio|smartphone|camera|webcam|ring\s+light)\b/i.test(
      text,
    )
  ) {
    const cues: string[] = [];
    if (/\b(microphone|usb\s+mic|headset|headphones)\b/i.test(text)) {
      cues.push("headphones or a clear microphone");
    }
    if (/\b(quiet\s+room|quiet\s+space|studio)\b/i.test(text)) {
      cues.push("a quiet recording space");
    }
    if (/\b(smartphone|camera|webcam)\b/i.test(text)) {
      cues.push("a smartphone or camera");
    }
    if (cues.length > 0) {
      conditions.push({
        kind: "equipment",
        label: "Equipment needed",
        detail: `Requires ${cues.join(", ")}. See full requirements below.`,
      });
    }
  }

  // 6. Required assessment
  if (spec?.assessment && Object.hasOwn(examNames, spec.assessment)) {
    conditions.push({
      kind: "assessment",
      label: "Required assessment",
      detail: `Complete the ${examNames[spec.assessment]} assessment before submitting your application.`,
    });
  }

  // 7. Application deadline
  if (spec?.deadline) {
    conditions.push({
      kind: "deadline",
      label: "Application deadline",
      detail: `Apply by ${spec.deadline} (Manila time).`,
    });
  }

  // 8. Explicit résumé policy for adaptive roles
  if (spec?.resume === "none") {
    conditions.push({
      kind: "resume",
      label: "No résumé required",
      detail: "This project does not ask for a résumé upload.",
    });
  } else if (spec?.resume === "required") {
    conditions.push({
      kind: "resume",
      label: "Résumé required",
      detail: "Attach your résumé before submitting.",
    });
  }

  return conditions;
}

export interface DescriptionSection {
  heading: string | null;
  paragraphs: string[];
  bullets: string[];
}

const KNOWN_SECTION_HEADINGS = new Map<string, string>([
  ["task", "The task"],
  ["the task", "The task"],
  ["what you'll do", "What you'll do"],
  ["what you will do", "What you'll do"],
  ["about the role", "About the role"],
  ["overview", "Overview"],
  ["responsibilities", "Responsibilities"],
  ["eligibility", "Eligibility"],
  ["who can apply", "Eligibility"],
  ["requirements", "Requirements"],
  ["qualifications", "Qualifications"],
  ["example", "Example"],
  ["examples", "Examples"],
  ["sample task", "Example"],
  ["schedule", "Schedule"],
  ["availability", "Schedule"],
  ["commitment", "Schedule"],
  ["pay", "Pay & terms"],
  ["payment", "Pay & terms"],
  ["payment process", "Pay & terms"],
  ["compensation", "Pay & terms"],
  ["pay and terms", "Pay & terms"],
  ["pay & terms", "Pay & terms"],
  ["next steps", "Next steps"],
  ["how it works", "Next steps"],
  ["how to apply", "Next steps"],
  ["equipment", "Equipment"],
  ["recording rights", "Recording rights"],
  ["notes", "Notes"],
]);

function matchSectionHeading(line: string): { heading: string; rest: string } | null {
  const cleaned = line
    .trim()
    .replace(/^#{1,4}\s+/, "")
    .replace(/^\*\*(.+?)\*\*$/, "$1")
    .trim();
  if (!cleaned) return null;

  // Standalone heading (optionally ending with colon)
  const standaloneKey = cleaned.replace(/:$/, "").toLowerCase();
  const standalone = KNOWN_SECTION_HEADINGS.get(standaloneKey);
  if (standalone) {
    return { heading: standalone, rest: "" };
  }

  // Inline "Heading: body text"
  const colonIdx = cleaned.indexOf(":");
  if (colonIdx > 0 && colonIdx <= 32) {
    const prefix = cleaned.slice(0, colonIdx).replace(/\*\*/g, "").trim().toLowerCase();
    const matched = KNOWN_SECTION_HEADINGS.get(prefix);
    if (matched) {
      return { heading: matched, rest: cleaned.slice(colonIdx + 1).trim() };
    }
  }

  return null;
}

export function parseStructuredDescription(description: string): DescriptionSection[] {
  const rawLines = (description ?? "").replace(/\r\n?/g, "\n").split("\n");
  const sections: DescriptionSection[] = [];
  let current: DescriptionSection = { heading: null, paragraphs: [], bullets: [] };
  let buffer: string[] = [];

  function flushParagraph() {
    if (buffer.length > 0) {
      current.paragraphs.push(buffer.join(" ").trim());
      buffer = [];
    }
  }

  function pushCurrent() {
    flushParagraph();
    if (current.heading !== null || current.paragraphs.length > 0 || current.bullets.length > 0) {
      sections.push(current);
    }
  }

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }

    const headingMatch = matchSectionHeading(trimmed);
    if (headingMatch) {
      pushCurrent();
      current = { heading: headingMatch.heading, paragraphs: [], bullets: [] };
      if (headingMatch.rest) {
        buffer.push(headingMatch.rest);
      }
      continue;
    }

    if (/^[-•*]\s+/.test(trimmed)) {
      flushParagraph();
      current.bullets.push(trimmed.replace(/^[-•*]\s+/, "").trim());
      continue;
    }

    buffer.push(trimmed);
  }

  pushCurrent();

  if (sections.length === 0 && description.trim()) {
    return [{ heading: null, paragraphs: [description.trim()], bullets: [] }];
  }

  return sections;
}

export type ChecklistStatus =
  | "required"
  | "optional"
  | "recommended"
  | "provided"
  | "completed"
  | "not_requested";

export interface PreparationChecklistItem {
  key: string;
  label: string;
  status: ChecklistStatus;
  statusLabel: string;
  detail: string;
  actionLabel?: string;
  actionHref?: string;
}

export function buildPreparationChecklist(
  job: JobTextFields,
  context: {
    jobId: string;
    signedIn: boolean;
    resumeReady: boolean;
    resumeName?: string | null;
    passedDomains?: string[];
    hasCredentials?: boolean;
    hasSample?: boolean;
  },
): PreparationChecklistItem[] {
  const items: PreparationChecklistItem[] = [];
  const spec = job.intakeForm ?? null;
  const targetPath = spec
    ? `/careers/jobs/${context.jobId}/apply`
    : `/careers/jobs/${context.jobId}`;
  const resumePolicy = spec ? spec.resume : "required";

  // 1. Résumé
  if (resumePolicy === "none") {
    items.push({
      key: "resume",
      label: "Résumé",
      status: "not_requested",
      statusLabel: "Not requested",
      detail: "This project does not ask for a résumé upload.",
    });
  } else if (context.resumeReady) {
    items.push({
      key: "resume",
      label: "Résumé",
      status: "provided",
      statusLabel: "Provided",
      detail: context.resumeName || "Saved on your profile.",
      actionLabel: "Change",
      actionHref: "/careers/profile#profile-resume",
    });
  } else {
    const statusLabel =
      resumePolicy === "required"
        ? "Required"
        : resumePolicy === "recommended"
          ? "Recommended"
          : "Optional";
    items.push({
      key: "resume",
      label: "Résumé",
      status: resumePolicy,
      statusLabel,
      detail:
        resumePolicy === "required"
          ? "Upload a PDF or DOCX (up to 5 MB) before submitting."
          : "You can attach a résumé from your profile if helpful.",
      actionLabel: context.signedIn ? "Add résumé" : "Sign in to upload",
      actionHref: context.signedIn
        ? `/onboarding?next=${encodeURIComponent(targetPath)}`
        : `/login?next=${encodeURIComponent(targetPath)}`,
    });
  }

  // 2. Assessment (Domain Calibration)
  if (spec?.assessment && Object.hasOwn(examNames, spec.assessment)) {
    const trackName = examNames[spec.assessment];
    const passed = (context.passedDomains ?? []).includes(spec.assessment);
    if (passed) {
      items.push({
        key: "assessment",
        label: `${trackName} assessment`,
        status: "completed",
        statusLabel: "Completed",
        detail: "Passed and linked to your profile.",
      });
    } else {
      items.push({
        key: "assessment",
        label: `${trackName} assessment`,
        status: "required",
        statusLabel: "Required",
        detail: `Complete the ${trackName} assessment before submitting.`,
        actionLabel: context.signedIn ? "Take assessment" : "Sign in to start",
        actionHref: context.signedIn
          ? `/calibration?domain=${encodeURIComponent(spec.assessment)}&next=${encodeURIComponent(targetPath)}`
          : `/login?next=${encodeURIComponent(`/calibration?domain=${encodeURIComponent(spec.assessment)}&next=${encodeURIComponent(targetPath)}`)}`,
      });
    }
  }

  // 3. Work sample
  if (spec && spec.sample !== "none") {
    items.push({
      key: "sample",
      label: "Work sample",
      status: context.hasSample ? "provided" : spec.sample,
      statusLabel: context.hasSample
        ? "Provided"
        : spec.sample === "required"
          ? "Required"
          : spec.sample === "recommended"
            ? "Recommended"
            : "Optional",
      detail: context.hasSample
        ? "Sample link saved in your expertise profile."
        : "Share an HTTPS link to a sample you are allowed to disclose.",
      actionLabel: context.hasSample ? "Update" : "Add in application",
      actionHref: context.hasSample
        ? "/careers/expertise"
        : context.signedIn
          ? `/careers/jobs/${context.jobId}/apply`
          : `/login?next=${encodeURIComponent(targetPath)}`,
    });
  }

  // 4. Credentials
  if (spec && spec.credentials !== "none") {
    items.push({
      key: "credentials",
      label: "Credentials",
      status: context.hasCredentials ? "provided" : spec.credentials,
      statusLabel: context.hasCredentials
        ? "Provided"
        : spec.credentials === "required"
          ? "Required"
          : spec.credentials === "recommended"
            ? "Recommended"
            : "Optional",
      detail: context.hasCredentials
        ? "Saved in your expertise profile (name and issuer only)."
        : "List license or certification names only — omit ID numbers.",
      actionLabel: context.hasCredentials ? "Update" : "Add in expertise",
      actionHref: context.signedIn
        ? "/careers/expertise"
        : `/login?next=${encodeURIComponent("/careers/expertise")}`,
    });
  }

  // 5. Supporting document
  if (spec && spec.document !== "none") {
    const label = spec.documentLabel?.trim() || "Supporting document";
    items.push({
      key: "document",
      label,
      status: spec.document,
      statusLabel:
        spec.document === "required"
          ? "Required"
          : spec.document === "recommended"
            ? "Recommended"
            : "Optional",
      detail: "Provide an HTTPS link accessible to ACES recruitment.",
    });
  }

  return items;
}

