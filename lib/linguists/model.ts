import { z } from "zod";
export const skills = ["Listening", "Speaking", "Reading", "Writing"] as const;
export const roles = [
  "Speech evaluator",
  "TTS evaluator",
  "Transcriptionist",
  "Translator",
  "Localization specialist",
  "QA reviewer",
  "Voice contributor",
  "Language lead",
] as const;
export const background = [
  "First language",
  "Heard regularly growing up",
  "Learned later",
  "Other",
  "Prefer not to say",
] as const;
export const levels = [
  "Not rated",
  "Basic",
  "Conversational",
  "Professional",
  "Advanced",
] as const;
const name = z
  .string()
  .trim()
  .max(80)
  .regex(/^[^\r\n<>]*$/);
const short = name.min(1);
export const profile = z.strictObject({
  language: short,
  variety: name,
  background: z.enum(background),
  context: z.string().trim().max(600),
  levels: z.array(z.enum(levels)).length(4),
  roles: z.array(z.enum(roles)).max(8),
  years: z.string().regex(/^([0-9]|[1-9][0-9])?$/),
  pairs: z.string().trim().max(300),
  credentials: z.string().trim().max(400),
  experience: z.string().trim().max(500),
});
export type Profile = z.infer<typeof profile>;
export const exam = z.strictObject({
  language: short,
  variety: name,
  title: short,
  role: z.enum(roles),
  job: z.string().max(120),
  required: z.boolean(),
  skills: z.array(z.enum(skills)).min(1).max(4),
  guidelines: z.string().trim().min(10).max(2000),
  cases: z
    .array(
      z.strictObject({
        prompt: z.string().trim().min(3).max(800),
        key: z.string().trim().min(2).max(600),
      }),
    )
    .min(2)
    .max(30),
});
export type Exam = z.infer<typeof exam>;
export type Offer = Omit<Exam, "cases"> & {
  id: string;
  count: number;
  active: boolean;
};
export type Task = {
  prompt: string;
  listen?: string;
  live?: boolean;
  key?: string;
};
export type Attempt = {
  id: string;
  track: string;
  label: string;
  state: string;
  created: number;
  submitted: number | null;
  decided: number | null;
  feedback: string | null;
  score: number | null;
  version: string;
};
export type Card = Profile & {
  id: string;
  revision: number;
  attempts: Attempt[];
};
export type ReviewItem = Attempt & {
  tasks: Task[];
  answers: string[];
  appeal: string | null;
  audio: number[];
  background?: string;
  context?: string;
  contact?: string;
  credentials?: string;
  criteria?: string;
  prior?: string[];
};
export type Entry = {
  name: string;
  owner: string;
  zone: string;
  hours: number;
  confirmed: number;
  ready: boolean;
  quality: number | null;
  card: Card;
};
export type QueueItem = {
  id: string;
  label: string;
  language: string;
  variety: string;
  state: string;
  mine: boolean;
  busy: boolean;
  submitted: number;
};
export const pending = [
  "Draft",
  "Submitted",
  "Second review",
  "Adjudication",
  "Appealed",
];
export const active = (card: Card, track: string) =>
  card.attempts.find((a) => a.track === track && pending.includes(a.state));
export const passed = (card: Card, track: string) =>
  card.attempts.some((a) => a.track === track && a.state === "Passed");
export function matches(card: Profile, offer: Offer) {
  return (
    card.language.toLowerCase() === offer.language.toLowerCase() &&
    (!offer.variety ||
      card.variety.toLowerCase() === offer.variety.toLowerCase())
  );
}
export function cutoff(role: string) {
  return role === "QA reviewer" || role === "Language lead" ? 95 : 90;
}
export function languageName(value: string) {
  const names: Record<string, string> = {
    tl: "Tagalog",
    fil: "Filipino",
    ceb: "Cebuano",
    en: "English",
    "en-ph": "English",
    "tl-ph": "Tagalog",
    ja: "Japanese",
    ko: "Korean",
    es: "Spanish",
    id: "Indonesian",
    fr: "French",
    de: "German",
    pt: "Portuguese",
  };
  const key = value.trim().toLowerCase();
  return Object.hasOwn(names, key) ? names[key] : value.trim();
}
export const skillTips = {
  Listening:
    "Listen for negation and sequence. Repeat the destination and the stop to avoid.",
  Speaking:
    "Explain a change of plan to a friend, then to a customer. Listen for clear phrasing and changes in register.",
  Reading:
    "Underline the deadline, the exception and who must act before summarizing a message.",
  Writing:
    "Rewrite a literal translation for a customer. Check the meaning, grammar and punctuation aloud.",
};
