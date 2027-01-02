import {domains,pathKeys,pathways} from "./intake";
export type RoleChecklistGroup = {
  category: string;
  roles: string[];
};

export const ROLE_CHECKLIST_GROUPS: readonly RoleChecklistGroup[] = [
  {
    category: "Data & Multimodal Annotation",
    roles: [
      "Multimodal Data Annotator",
      "Audio & Speech Transcriber",
      "Image & Video Segmentation Specialist",
      "Data Collection Contributor",
    ],
  },
  {
    category: "Model Evaluation & AI Training",
    roles: [
      "AI Model Evaluator",
      "RLHF & Prompt Engineer",
      "Red-Teaming & AI Safety Evaluator",
      "Bilingual / Multilingual AI Trainer",
    ],
  },
  {
    category: "Quality & Operations",
    roles: [
      "Multimodal QA Specialist",
      "Annotation Team Lead",
      "Project Operations Coordinator",
    ],
  },
  {
    category: "Engineering & Technical",
    roles: [
      "AI Data Pipeline Engineer",
      "Software / Web Engineer",
      "Machine Learning Engineer",
    ],
  },
  {
    category: "Domain Specialists",
    roles: [
      "STEM & Coding Specialist",
      "Medical & Healthcare Specialist",
      "Legal & Compliance Specialist",
      "Multimodal & VLM Evaluation Specialist",
      "Finance & Accounting Specialist",
      "Creative Writing & Editorial Specialist",
    ],
  },
  {category:"Opportunity pathways",roles:pathKeys.map(key=>pathways[key][0])},
] as const;

export const SPECIALIST_DOMAINS = [
  "Medicine & Healthcare",
  "Software Engineering & Computer Science",
  "Law & Regulatory Compliance",
  "Multimodal & Vision-Language AI (VLM)",
  "Finance, Accounting & Economics",
  "Mathematics, Statistics & Data Science",
  "Biology, Chemistry & Life Sciences",
  "Physics & Core Engineering",
  "Linguistics, Translation & Languages",
  "Creative Writing & Journalism",
  "Business Strategy & Operations",
  "Education & Academic Research",
  ...domains.filter(d=>!["Medicine & healthcare"].includes(d)),
  "Other Specialized Domain",
] as const;

export const LEGACY_SPECIALIST_DOMAIN_MAP: Record<
  string,
  (typeof SPECIALIST_DOMAINS)[number]
> = {
  "Law & Regulatory Compliance": "Law & legal services",
  "Finance, Accounting & Economics": "Finance & accounting",
  "Computer science": "Software Engineering & Computer Science",
  "Education & Academic Research": "Education",
  "Linguistics, Translation & Languages": "Linguistics & translation",
  "Business Strategy & Operations": "Business & management",
  "Mathematics, Statistics & Data Science": "Mathematics & statistics",
  "Physics & Core Engineering": "Engineering",
  "Biology, Chemistry & Life Sciences": "Natural sciences",
  "Medicine & healthcare": "Medicine & Healthcare",
};

export const CANONICAL_SPECIALIST_DOMAINS: readonly (typeof SPECIALIST_DOMAINS)[number][] = [
  "Medicine & Healthcare",
  "Software Engineering & Computer Science",
  "Law & legal services",
  "Multimodal & Vision-Language AI (VLM)",
  "Finance & accounting",
  "Mathematics & statistics",
  "Natural sciences",
  "Engineering",
  "Data science",
  "Cybersecurity",
  "Education",
  "Linguistics & translation",
  "Creative Writing & Journalism",
  "Business & management",
  "Psychology & behavioral science",
  "Humanities",
  "Social sciences",
  "Agriculture & environment",
  "Architecture & construction",
  "Arts & entertainment",
  "Sports & fitness",
  "Hospitality & tourism",
  "Transportation & logistics",
  "Skilled trades",
  "Public administration",
  "Lifestyle & consumer expertise",
  "Veterinary science",
  "Earth & space sciences",
  "Energy & utilities",
  "Marketing & communications",
  "Manufacturing",
  "Social work",
  "Other Specialized Domain",
];

export function normalizeSpecialistDomain(label: string): string {
  const trimmed = label.trim();
  return LEGACY_SPECIALIST_DOMAIN_MAP[trimmed] ?? trimmed;
}

export const EXPERIENCE_LEVELS = [
  "0–2 years",
  "3–5 years",
  "6–10 years",
  "10+ years",
] as const;

export const CREDENTIAL_LEVELS = [
  "Bachelor’s degree",
  "Master’s degree",
  "Doctorate / PhD",
  "Licensed Professional (MD, JD, CPA, RN, Engr.)",
  "Industry Practitioner / Portfolio",
] as const;

export function buildRoleChecklistGroups(
  extraTitles: string[] = [],
): RoleChecklistGroup[] {
  const known = new Set<string>();
  const groups: RoleChecklistGroup[] = ROLE_CHECKLIST_GROUPS.map((group) => {
    for (const role of group.roles) known.add(role.toLowerCase());
    return { category: group.category, roles: [...group.roles] };
  });

  const extra = extraTitles
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !known.has(t.toLowerCase()));

  if (extra.length > 0) {
    const uniqueExtra = [...new Set(extra)];
    groups.unshift({
      category: "Currently Open Roles",
      roles: uniqueExtra,
    });
  }

  return groups;
}

export function parseInterestedRoles(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return [
      ...new Set(
        raw
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 30),
      ),
    ];
  }
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parseInterestedRoles(parsed);
  } catch {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30);
  }
  return [];
}

export function serializeInterestedRoles(roles: string[]): string {
  return JSON.stringify(parseInterestedRoles(roles));
}
