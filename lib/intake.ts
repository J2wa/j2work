import { z } from "zod";
import { CALIBRATION_DOMAINS } from "./calibration-catalog";

export const pathways = {
  expert: [
    "Domain expert",
    "Apply professional knowledge",
    "domains specialty profession years education credentials research industry tasks experience portfolio",
  ],
  ai: [
    "AI training & evaluation",
    "Rate answers, write prompts or test models",
    "tasks modalities tools experience years",
  ],
  annotation: [
    "Data annotation",
    "Label text, images, video, audio or LiDAR",
    "modalities tools techniques experience years",
  ],
  language: [
    "Language & localization",
    "Translate, transcribe or review language",
    "native dialect proficiency pairs experience",
  ],
  voice: [
    "Voice & speech",
    "Record dialogue, narrate or act",
    "native dialect range equipment studio sample",
  ],
  collection: [
    "Data collection",
    "Contribute photos, video or recordings",
    "equipment setting preferences",
  ],
  creative: [
    "Creative & media",
    "Music, writing, art, photography or video",
    "discipline instruments genres tools portfolio sample experience",
  ],
  tech: [
    "Engineering & technology",
    "Build software, data systems or AI",
    "specialty stack tools portfolio years credentials",
  ],
  qa: [
    "Quality assurance",
    "Audit work and improve guidelines",
    "modalities audits tools team years",
  ],
  ops: [
    "Management & operations",
    "Lead teams, recruit or run projects",
    "industry team tools years credentials",
  ],
  study: [
    "Research participation",
    "Join surveys and usability studies",
    "equipment preferences",
  ],
  general: [
    "General contributor",
    "Start here with any experience level",
    "interests basics training",
  ],
  other: [
    "Other expertise",
    "Add any profession or specialty",
    "profession specialty tasks experience portfolio",
  ],
} as const;
export type Pathway = keyof typeof pathways;
export const pathKeys = Object.keys(pathways) as Pathway[];
export const domains = [
  "Medicine & healthcare",
  "Law & legal services",
  "Finance & accounting",
  "Mathematics & statistics",
  "Natural sciences",
  "Engineering",
  "Computer science",
  "Education",
  "Psychology & behavioral science",
  "Business & management",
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
  "Linguistics & translation",
  "Cybersecurity",
  "Veterinary science",
  "Earth & space sciences",
  "Energy & utilities",
  "Marketing & communications",
  "Manufacturing",
  "Social work",
  "Data science",
];
export const labels: Record<string, string> = {
  country: "Country or region",
  city: "City or area",
  languages: "Languages",
  skills: "Skills",
  hours: "Available hours per week",
  schedule: "Preferred schedule",
  timezone: "Time zone",
  domains: "Fields of expertise",
  specialty: "Specializations",
  profession: "Professional title",
  years: "Years of relevant experience",
  education: "Education or training",
  credentials: "Licenses and certifications",
  research: "Research and publications",
  industry: "Industries",
  tasks: "Preferred tasks",
  experience: "Related work, including any AI experience",
  portfolio: "Portfolio, GitHub or professional link",
  modalities: "Data types and evaluation methods",
  tools: "Tools and platforms",
  techniques: "Annotation techniques",
  native: "Native languages",
  dialect: "Dialects and accents",
  proficiency: "Proficiency by language",
  pairs: "Translation pairs",
  range: "Voice type and range",
  equipment: "Devices, models and equipment",
  studio: "Recording environment",
  sample: "Work sample link",
  setting: "Available capture environments",
  preferences: "Activities you are comfortable with",
  discipline: "Creative specialties",
  instruments: "Instruments and music theory",
  genres: "Genres and styles",
  stack: "Programming languages and frameworks",
  audits: "Audit and guideline experience",
  team: "Team size and leadership experience",
  interests: "Interests",
  basics: "Computer and smartphone skills",
  training: "Training preferences",
  document: "Supporting document link",
};
export const availability = ["hours", "schedule", "timezone"];
export const shared = ["country", "city", "languages", "skills"];
export const links = ["sample", "portfolio", "document"];
export const isLink = (value: string) => {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
};
const pathSchema = z.enum(pathKeys);
const text = z.string().trim().max(500);
const rule = z.enum(["none", "optional", "recommended", "required"]);
export const formSchema = z.strictObject({
  path: pathSchema,
  resume: rule,
  sample: rule,
  credentials: rule,
  document: rule,
  expertise: text,
  language: text,
  equipment: text,
  eligibility: text,
  documentLabel: text,
  minYears: z.number().int().min(0).max(100),
  headcount: z.number().int().min(0).max(1000000),
  deadline: z.union([z.literal(""), z.iso.date()]),
  assessment: z.union([z.literal(""), z.enum(CALIBRATION_DOMAINS)]),
  questions: z
    .array(
      z.strictObject({
        label: z.string().trim().min(1).max(240),
        required: z.boolean(),
      }),
    )
    .max(12),
});
export type FormSpec = z.infer<typeof formSchema>;
export function defaultForm(path: Pathway): FormSpec {
  const beginner = ["collection", "study", "general"].includes(path);
  return {
    path,
    resume:
      path === "ops"
        ? "required"
        : beginner
          ? "none"
          : ["annotation", "voice", "creative"].includes(path)
            ? "optional"
            : "recommended",
    sample: ["creative", "voice"].includes(path) ? "recommended" : "none",
    credentials: ["expert", "tech", "ops"].includes(path) ? "optional" : "none",
    document: "none",
    expertise: "",
    language: "",
    equipment: "",
    eligibility: "",
    documentLabel: "",
    minYears: 0,
    headcount: 0,
    deadline: "",
    assessment: "",
    questions: [],
  };
}
export function fieldsFor(paths: Pathway[], spec?: FormSpec) {
  const all = new Set([
    ...shared,
    ...paths.flatMap((p) => pathways[p][2].split(" ")),
    ...availability,
  ]);
  if (spec) {
    for (const k of ["sample", "credentials", "document"] as const)
      if (spec[k] === "none") all.delete(k);
      else all.add(k);
    if (spec.minYears) all.add("years");
    if (spec.expertise) all.add("specialty");
    if (spec.equipment) all.add("equipment");
  }
  return [...all];
}
export function requiredFields(s: FormSpec) {
  return [
    "country",
    ...(s.language ? ["languages"] : []),
    ...(s.minYears ? ["years"] : []),
    ...(s.expertise ? ["specialty"] : []),
    ...(s.equipment ? ["equipment"] : []),
    ...(["sample", "credentials", "document"] as const).filter(
      (k) => s[k] === "required",
    ),
  ];
}
export const detailsSchema = z.strictObject({
  paths: z
    .array(pathSchema)
    .min(1)
    .max(pathKeys.length)
    .refine((a) => new Set(a).size === a.length),
  values: z.record(
    z.string().refine((k) => Object.hasOwn(labels, k)),
    z.string().trim().max(2500),
  ),
});
export type Details = z.infer<typeof detailsSchema>;
export const submissionSchema = z.strictObject({
  details: detailsSchema,
  answers: z.array(text).max(12),
  confirmed: z.boolean(),
  attach: z.boolean(),
  version: z.string().max(16000),
});
export type Submission = z.infer<typeof submissionSchema>;
export type Snapshot = {
  form: FormSpec;
  details: Details;
  answers: string[];
  confirmed: boolean;
};
export function clean(d: Details, s?: FormSpec): Details {
  const keys = fieldsFor(d.paths, s);
  return {
    paths: d.paths,
    values: Object.fromEntries(
      Object.entries(d.values).filter(([k, v]) => keys.includes(k) && v),
    ),
  };
}
export function invalidDetails(d: Details) {
  for (const [k, v] of Object.entries(d.values)) {
    if (!v) continue;
    if (v.length > 500 && !["skills", "languages"].includes(k))
      return labels[k] + " must fit in 500 characters.";
    if (links.includes(k) && !isLink(v))
      return labels[k] + " needs a valid HTTPS address.";
    if (
      ["hours", "years"].includes(k) &&
      (!/^\d{1,3}$/.test(v) || Number(v) > (k === "hours" ? 80 : 100))
    )
      return "Check " + labels[k].toLowerCase() + ".";
    if (
      ["skills", "languages"].includes(k) &&
      (splitTags(v).length > 30 || splitTags(v).some((x) => x.length > 80))
    )
      return "Use up to 30 " + k + " of 80 characters each.";
    if (k === "timezone")
      try {
        Intl.DateTimeFormat(undefined, { timeZone: v });
      } catch {
        return "Use a time zone like Asia/Manila.";
      }
  }
}
export const splitTags = (v: string) => [
  ...new Set(
    v
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
export const expired = (s: FormSpec, now = Date.now()) =>
  Boolean(s.deadline && now > Date.parse(s.deadline + "T23:59:59.999+08:00"));
export function validateSubmission(s: FormSpec, x: Submission) {
  if (expired(s)) return "The application deadline has passed.";
  if (
    x.version !== JSON.stringify(s) ||
    x.details.paths.length !== 1 ||
    x.details.paths[0] !== s.path ||
    x.answers.length !== s.questions.length
  )
    return "This form changed. Refresh and review the current requirements.";
  const issue = invalidDetails(x.details);
  if (issue) return issue;
  for (const k of requiredFields(s))
    if (!x.details.values[k]?.trim()) return labels[k] + " is required.";
  if (Number(x.details.values.years) < s.minYears)
    return (
      "This project requires at least " + s.minYears + " years of experience."
    );
  if (s.questions.some((q, i) => q.required && !x.answers[i]?.trim()))
    return "Answer all required screening questions.";
  if (!x.confirmed)
    return "Confirm the project requirements before submitting.";
  if (s.resume === "required" && !x.attach) return "Attach a resume to apply.";
  if (s.resume === "none" && x.attach)
    return "This project does not request a resume.";
}
export const examNames = {
  medical_clinical: "Medical and clinical",
  legal_compliance: "Legal and compliance",
  vlm_multimodal: "Multimodal",
  speech_vla: "Speech",
};
export function requirements(s: FormSpec) {
  return [
    s.expertise && "Expertise · " + s.expertise,
    s.language && "Language · " + s.language,
    s.equipment && "Equipment · " + s.equipment,
    s.minYears ? "Experience · " + s.minYears + "+ years" : "",
    s.eligibility,
    s.assessment &&
      "Complete calibration before applying · " + examNames[s.assessment],
    "Résumé · " + (s.resume === "none" ? "not requested" : s.resume),
    s.credentials !== "none" && "Credentials · " + s.credentials,
    s.sample !== "none" && "Work sample · " + s.sample,
    s.document !== "none" &&
      (s.documentLabel || "Document") + " · " + s.document,
    s.deadline && "Apply by " + s.deadline + " (Manila time)",
    s.headcount ? "Target openings · " + s.headcount : "",
  ].filter((x): x is string => !!x);
}
