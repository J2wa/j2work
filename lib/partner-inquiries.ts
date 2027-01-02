import { z } from "zod";

export const PARTNER_INQUIRY_STATUSES = [
  "new",
  "reviewing",
  "scoping",
  "closed",
] as const;
export type PartnerInquiryStatus = (typeof PARTNER_INQUIRY_STATUSES)[number];

export const PARTNER_POD_SIZES = [
  "pilot_5_10",
  "standard_10_30",
  "enterprise_30_plus",
] as const;
export type PartnerPodSize = (typeof PARTNER_POD_SIZES)[number];

export const PARTNER_TIMELINES = [
  "immediate",
  "this_month",
  "next_quarter",
  "exploring",
] as const;
export type PartnerTimeline = (typeof PARTNER_TIMELINES)[number];

export const PARTNER_BENCH_OPTIONS = [
  "Medical & Clinical",
  "Legal & Compliance",
  "Multimodal VLM",
  "SEA Speech & Audio",
  "Software & Agents",
  "Finance & Quantitative",
] as const;
export type PartnerBenchOption = (typeof PARTNER_BENCH_OPTIONS)[number];

export const PARTNER_STATUS_LABELS: Record<PartnerInquiryStatus, string> = {
  new: "New",
  reviewing: "Reviewing",
  scoping: "Scoping",
  closed: "Closed",
};

export const PARTNER_POD_SIZE_LABELS: Record<PartnerPodSize, string> = {
  pilot_5_10: "Pilot pod (5–10 experts)",
  standard_10_30: "Standard pod (10–30 experts)",
  enterprise_30_plus: "Enterprise bench (30+ experts)",
};

export const PARTNER_TIMELINE_LABELS: Record<PartnerTimeline, string> = {
  immediate: "Immediate (within 1–2 weeks)",
  this_month: "This month",
  next_quarter: "Next quarter",
  exploring: "Exploring options",
};

export const partnerInquiryCreateSchema = z
  .object({
    companyName: z
      .string()
      .trim()
      .min(2, "Enter your company or AI lab name.")
      .max(140, "Keep the company name under 140 characters."),
    contactName: z
      .string()
      .trim()
      .min(2, "Enter your name.")
      .max(120, "Keep your name under 120 characters."),
    workEmail: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .pipe(z.email("Enter a valid work email address.")),
    domains: z
      .array(z.enum(PARTNER_BENCH_OPTIONS))
      .min(1, "Select at least one expert bench.")
      .max(6, "Select up to 6 expert benches."),
    podSize: z.enum(PARTNER_POD_SIZES),
    timeline: z.enum(PARTNER_TIMELINES).default("this_month"),
    workflowNotes: z
      .string()
      .trim()
      .max(2000, "Keep workflow notes under 2,000 characters.")
      .default(""),
  })
  .strict();

export type PartnerInquiryCreateInput = z.infer<
  typeof partnerInquiryCreateSchema
>;

export const partnerInquiryUpdateSchema = z
  .object({
    status: z.enum(PARTNER_INQUIRY_STATUSES),
    reviewerNotes: z
      .string()
      .trim()
      .max(2000, "Keep reviewer notes under 2,000 characters.")
      .optional(),
  })
  .strict();

export type PartnerInquiryUpdateInput = z.infer<
  typeof partnerInquiryUpdateSchema
>;

export function formatPartnerReferenceCode(id: string): string {
  return `POD-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export function parsePartnerDomains(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}
