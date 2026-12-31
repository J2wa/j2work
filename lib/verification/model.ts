import { z } from "zod";
export const checks = ["Speech", "Education", "Identity", "Residence"] as const;
export type Section = (typeof checks)[number];
export const modes = ["Required", "Optional", "Off"] as const;
const mode = z.enum(modes);
const field = z.string().trim().max(120);
export const specSchema = z
  .strictObject({
    title: field.min(2),
    language: field.min(2),
    variety: field,
    client: field,
    job: field,
    Education: mode,
    Identity: mode,
    Residence: mode,
    history: z.boolean(),
    intro: z.boolean(),
    count: z
      .number()
      .int()
      .refine((n) => [4, 6, 8, 10].includes(n)),
    random: z.boolean(),
    recording: z.enum(["Separate", "Continuous", "Either"]),
    seconds: z.number().int().min(45).max(120),
    attempts: z.number().int().min(1).max(10),
    prompts: z.array(z.string().trim().min(2).max(420)).min(4).max(100),
  })
  .refine(
    (s) =>
      new Set(s.prompts).size === s.prompts.length &&
      s.prompts.length >= s.count,
    "Supply enough distinct sentences.",
  );
export type Spec = z.infer<typeof specSchema>;
export type Template = { id: string; spec: Spec; enabled: boolean };
export const banks = {
  English: [
    "The weather changed unexpectedly while we were walking through the city.",
    "Could you please confirm whether the meeting has been moved to Thursday?",
    "She purchased three hundred and twenty-five tickets for the event.",
    "Although the journey was exhausting, everyone agreed it was worth the effort.",
    "The driver waited near the old bridge until the rain stopped.",
    "Would you prefer to travel by train or take the morning flight?",
    "My appointment is at half past eight on the seventeenth of November.",
    "Please keep your receipt until the package arrives.",
    "Before we start, does anyone have a question about the new schedule?",
    "They returned the borrowed books and picked up a map.",
  ],
  Tagalog: [
    "Maagang gumising si Ana upang maghanda para sa kanilang paglalakbay.",
    "Maaari mo bang ipaliwanag kung bakit naantala ang pagpupulong kahapon?",
    "Tatlong daan at limampung piso ang kabuuang halaga ng kaniyang binili.",
    "Kahit na malakas ang ulan, nagpatuloy pa rin sila sa kanilang paglalakad.",
    "Sa tapat ng paaralan tayo magkikita mamayang hapon.",
    "Anong oras darating ang huling tren mula sa Maynila?",
    "Dahan-dahan niyang binuksan ang lumang kahon.",
    "Pakibalik ang aklat bago magsara ang silid-aklatan.",
    "Kung may oras ka, samahan mo akong magpunta sa palengke.",
    "Dalawang linggo pa ang hihintayin bago ang bakasyon.",
  ],
};
const base: Spec = {
  title: "General linguist",
  language: "English",
  variety: "",
  job: "",
  client: "",
  Education: "Optional",
  Identity: "Optional",
  Residence: "Optional",
  history: false,
  intro: true,
  count: 4,
  random: true,
  recording: "Either",
  seconds: 90,
  attempts: 3,
  prompts: banks.English,
};
export const presets: Spec[] = [
  base,
  { ...base, title: "Speech recording", count: 6 },
  {
    ...base,
    title: "Appen-style recruitment",
    Education: "Required",
    history: true,
    random: false,
  },
  { ...base, title: "TTS evaluator" },
  {
    ...base,
    title: "Regional speech collection",
    count: 8,
    Residence: "Required",
    history: true,
  },
  { ...base, title: "Linguistic QA", Education: "Required" },
  {
    ...base,
    title: "Identity and residency",
    Identity: "Required",
    Residence: "Required",
  },
];
export const builtins: Template[] = [
  ...["English", "Tagalog"].map((language, i) => ({
    id: "general-" + i,
    spec: { ...base, language, prompts: i ? banks.Tagalog : banks.English },
    enabled: true,
  })),
  ...["English", "Tagalog"].map((language, i) => ({
    id: "identity-" + i,
    spec: {
      ...presets[6],
      language,
      prompts: i ? banks.Tagalog : banks.English,
    },
    enabled: true,
  })),
  ...["Australian English", "Singapore English", "South African English"].map(
    (variety, i) => ({
      id: "english-" + i,
      spec: { ...presets[2], title: "English speaker screening", variety },
      enabled: true,
    }),
  ),
];
export const idTypes = [
  "Passport",
  "National ID",
  "Driver’s license",
  "Residence permit",
  "Government photo ID",
];
export const residenceTypes = [
  "Residence certificate",
  "Residence permit",
  "National ID with address",
  "Driver’s license with address",
  "Utility bill",
  "Redacted bank statement",
];
export const eduTypes = [
  "Primary",
  "Secondary",
  "Senior high",
  "Bachelor’s",
  "Master’s",
  "Doctorate",
  "Certification",
  "Other",
];
const school = z.strictObject({
  level: field,
  institution: field,
  country: field,
  years: field,
  language: field,
  qualification: field,
});
const proof = z.strictObject({
  kind: field,
  country: field,
  expiry: z.union([z.literal(""), z.iso.date()]),
  back: z.boolean(),
});
export const formSchema = z.strictObject({
  first: field,
  home: field,
  current: field,
  birth: field,
  early: field,
  child: field,
  teen: field,
  school: field,
  other: field,
  years: field,
  statement: z.string().trim().max(700),
  education: z.array(school).max(16),
  Identity: proof,
  Residence: proof,
  mode: z.enum(["Separate", "Continuous"]),
  cuts: z
    .array(
      z
        .number()
        .nonnegative()
        .nullable()
        .transform((v) => v ?? 0),
    )
    .max(10),
});
export type Form = z.infer<typeof formSchema>;
export const emptySchool = {
  level: "Primary",
  institution: "",
  country: "",
  years: "",
  language: "",
  qualification: "",
};
const emptyProof = { kind: "", country: "", expiry: "", back: false };
export function blank(s: Spec): Form {
  return {
    first: "",
    home: "",
    current: "",
    birth: "",
    early: "",
    child: "",
    teen: "",
    school: "",
    other: "",
    years: "",
    statement: "",
    education: [],
    Identity: { ...emptyProof },
    Residence: { ...emptyProof },
    mode: s.recording === "Continuous" ? "Continuous" : "Separate",
    cuts: [],
  };
}
export type Evidence = {
  id: string;
  slot: string;
  seconds: number;
  mime: string;
};
export type Result = {
  outcome: "Approved" | "Retake" | "Review";
  notes: string;
  marks: number[];
  score?: number;
  date: number;
  intro?: boolean;
  read?: boolean;
  regional?: boolean;
  native?: boolean;
};
export type Decisions = Partial<Record<Section, Result>>;
export type Case = {
  id: string;
  template: string;
  spec: Spec;
  attempt: number;
  state: string;
  decisions: Decisions;
  created: number;
  submitted: number;
  completed: number;
  expires: number;
  sharing: boolean;
  name: string;
  emailVerified: boolean;
  hasResume: boolean;
  hasProfile: boolean;
  sections: Section[];
  files: Evidence[];
  form?: Form;
  events?: { action: string; actor: string; created: number }[];
};
export const weights = [25, 20, 15, 15, 15, 10];
export const criteria = [
  "Pronunciation accuracy",
  "Fluency",
  "Naturalness",
  "Intonation and prosody",
  "Reading accuracy",
  "Spontaneous proficiency",
];
export function rating(marks: number[], intro: boolean) {
  const w = weights.slice(0, intro ? 6 : 5);
  return Math.floor(
    marks.reduce((total, n, i) => total + n * w[i], 0) /
      w.reduce((a, b) => a + b, 0),
  );
}
export function resultLabel(n: number) {
  return n >= 95
    ? "Advanced proficiency"
    : n >= 90
      ? "Verified proficiency"
      : n >= 80
        ? "Secondary review"
        : "Reassessment recommended";
}
export function requested(s: Spec, f: Form): Section[] {
  return checks.filter(
    (k) =>
      k === "Speech" ||
      s[k] === "Required" ||
      (s[k] === "Optional" &&
        (k === "Education" ? f.education.length > 0 : !!f[k].kind)),
  );
}
export function slots(s: Spec, f: Form) {
  return f.mode === "Continuous"
    ? ["combined"]
    : [
        ...(s.intro ? ["intro"] : []),
        ...s.prompts.map((_, i) => "sentence" + i),
      ];
}
export function section(slot: string): Section {
  return slot.startsWith("Identity")
    ? "Identity"
    : slot.startsWith("Residence")
      ? "Residence"
      : slot.startsWith("school")
        ? "Education"
        : "Speech";
}
export function badges(d: Decisions) {
  const result: string[] = [];
  if (d.Speech?.outcome === "Approved") {
    result.push(resultLabel(d.Speech.score!));
    if (d.Speech.regional) result.push("Regional speech verified");
    if (d.Speech.native) result.push("Native declaration reviewed");
  }
  if (d.Identity?.outcome === "Approved") result.push("Identity verified");
  if (d.Residence?.outcome === "Approved") result.push("Residency verified");
  if (d.Education?.outcome === "Approved") result.push("Education reviewed");
  return result;
}
