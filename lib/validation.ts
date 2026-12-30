import { formSchema, submissionSchema } from "./intake";
import { z } from "zod";
import {
  CREDENTIAL_LEVELS,
  EXPERIENCE_LEVELS,
  SPECIALIST_DOMAINS,
} from "./role-catalog";

export const settings = ["Full-Time", "Part-Time", "Project-Basis"] as const;
export const MAX_RESUME_SIZE = 5 * 1024 * 1024;
export const resumeTypes = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export const interestedRolesSchema = z.preprocess((value) => {
  if (typeof value === "string") {
    if (!value.trim()) return [];
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return value;
}, z.array(z.string().trim().min(1).max(160)).max(30).default([]));

export function isValidIanaTimeZone(value: string): boolean {
  if (!value) return true;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const shortTagListSchema = z
  .array(z.string().trim().min(1).max(80))
  .max(30)
  .transform((items) => [...new Set(items)]);

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(120),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine(
      (v) => !v || /^[+\d\s().-]{7,30}$/.test(v),
      "Enter a valid phone number.",
    ),
  preferredWorkSetting: z.enum(settings, {
    error: "Choose your preferred work setting.",
  }),
  referredBy: z.string().trim().max(120),
  talentPoolOptIn: z.boolean(),
  interestedRoles: interestedRolesSchema,
  skills: shortTagListSchema.optional(),
  languages: shortTagListSchema.optional(),
  timeZone: z
    .string()
    .trim()
    .max(80)
    .refine(isValidIanaTimeZone, "Enter a valid IANA time zone (e.g. Asia/Manila).")
    .optional(),
  availableHoursPerWeek: z
    .number()
    .int()
    .min(0, "Available hours must be between 0 and 80.")
    .max(80, "Available hours must be between 0 and 80.")
    .nullable()
    .optional(),
  confirmAvailability: z.boolean().optional(),
  privacyNoticeVersion: z.string().trim().min(1).max(64).optional(),
});

export const signupSchema = profileSchema.extend({
  email: z.email("Enter a valid email address.").trim().toLowerCase().max(254),
  password: z.string().min(12, "Use at least 12 characters.").max(128),
});

export const loginSchema = z.object({
  email: z.email("Enter a valid email address.").trim().toLowerCase(),
  password: z.string().min(1, "Enter your password.").max(128),
});

export const applicationSchema = z.object({
  jobId: z.string().min(1).max(80),
  submission: submissionSchema.optional(),
  coverNote: z.string().trim().max(3000).default(""),
});

export const specialistSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name.").max(120),
    email: z
      .email("Enter a valid email address.")
      .trim()
      .toLowerCase()
      .max(254),
    primaryDomain: z.enum(SPECIALIST_DOMAINS, {
      error: "Select your primary domain of expertise.",
    }),
    specialtyDetails: z
      .string()
      .trim()
      .min(3, "Describe your specialty, degree, or license.")
      .max(240),
    yearsExperience: z.enum(EXPERIENCE_LEVELS, {
      error: "Select your years of experience.",
    }),
    highestCredential: z.enum(CREDENTIAL_LEVELS, {
      error: "Select your highest credential.",
    }),
    preferredWorkSetting: z.enum(settings).default("Project-Basis"),
    portfolioUrl: z
      .string()
      .trim()
      .max(500)
      .refine((value) => {
        if (!value) return true;
        try {
          const url = new URL(value);
          return url.protocol === "https:" && !url.username && !url.password;
        } catch {
          return false;
        }
      }, "Use a valid https:// link (LinkedIn, portfolio, or Scholar profile).")
      .default(""),
    availabilityNotes: z.string().trim().max(1000).default(""),
  })
  .strict();

export function resumeError(
  file: { name: string; size: number; type: string } | null,
) {
  if (!file) return "Upload your resume to continue.";
  if (file.size < 1 || file.size > MAX_RESUME_SIZE)
    return "Choose a file up to 5 MB.";
  if (!/\.(pdf|docx)$/i.test(file.name))
    return "Only PDF and DOCX files are accepted.";
  if (file.type && !resumeTypes.includes(file.type))
    return "Only PDF and DOCX files are accepted.";
  return null;
}

export const applicationStatuses = [
  "submitted",
  "reviewing",
  "shortlisted",
  "hired",
  "not_selected",
] as const;

export const statusLabels: Record<
  (typeof applicationStatuses)[number],
  string
> = {
  submitted: "Submitted",
  reviewing: "Under review",
  shortlisted: "Shortlisted",
  hired: "Hired",
  not_selected: "Not selected",
};

export const statusSchema = z
  .object({ status: z.enum(applicationStatuses) })
  .strict();

const rateCents = z
  .number()
  .int()
  .min(0)
  .max(100000000)
  .nullable()
  .optional();

export const opportunityTypes = [
  "hiring_now",
  "future_project_pool",
  "audition",
  "supplier_inquiry",
] as const;

export const opportunityTypeLabels: Record<
  (typeof opportunityTypes)[number],
  string
> = {
  hiring_now: "Hiring now",
  future_project_pool: "Future project pool",
  audition: "Audition",
  supplier_inquiry: "Supplier inquiry",
};

export const payUnits = [
  "per_hour",
  "per_accepted_recording",
  "per_audio_hour",
  "per_video_hour",
  "per_task",
  "per_project",
  "per_month",
  "pending",
] as const;

export const payUnitLabels: Record<(typeof payUnits)[number], string> = {
  per_hour: "Per hour",
  per_accepted_recording: "Per accepted recording",
  per_audio_hour: "Per finished audio hour",
  per_video_hour: "Per video hour",
  per_task: "Per task",
  per_project: "Per project",
  per_month: "Per month",
  pending: "Pending (shared before assignment)",
};

export const jobSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    department: z.string().trim().min(1).max(120),
    roleType: z.string().trim().min(1).max(120),
    workSetting: z.enum(settings),
    location: z.string().trim().min(1).max(160),
    remote: z.boolean(),
    headerImageUrl: z
      .string()
      .max(2048)
      .refine((value) => {
        if (/^\/api\/job-images\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(value))
          return true;
        let url: URL;
        try {
          url = new URL(value);
        } catch {
          return false;
        }
        return url.protocol === "https:" && !url.username && !url.password;
      }, "Use an HTTPS image URL without credentials.")
      .nullable()
      .optional(),
    hourlyRatePhpCents: rateCents,
    hourlyRatePhpMaxCents: rateCents,
    hourlyRateUsdCents: rateCents,
    hourlyRateUsdMaxCents: rateCents,
    opportunityType: z.enum(opportunityTypes).nullable().optional(),
    payUnit: z.enum(payUnits).nullable().optional(),
    paySummaryNote: z.string().trim().max(240).nullable().optional(),
    eligibleCountry: z.string().trim().max(120).nullable().optional(),
    languagesText: z.string().trim().max(240).nullable().optional(),
    summary: z.string().trim().min(1).max(500),
    description: z.string().trim().min(1).max(15000),
    requirements: z.string().trim().min(1).max(10000),
    isUrgent: z.boolean().default(false),
    isActive: z.boolean(),
    intakeForm: formSchema.nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.hourlyRatePhpMaxCents != null) {
      if (data.hourlyRatePhpCents == null) {
        ctx.addIssue({
          code: "custom",
          path: ["hourlyRatePhpCents"],
          message: "Enter a minimum PHP hourly rate when setting a maximum.",
        });
      } else if (data.hourlyRatePhpMaxCents < data.hourlyRatePhpCents) {
        ctx.addIssue({
          code: "custom",
          path: ["hourlyRatePhpMaxCents"],
          message: "Maximum PHP hourly rate must be at least the minimum.",
        });
      }
    }
    if (data.hourlyRateUsdMaxCents != null) {
      if (data.hourlyRateUsdCents == null) {
        ctx.addIssue({
          code: "custom",
          path: ["hourlyRateUsdCents"],
          message: "Enter a minimum USD hourly rate when setting a maximum.",
        });
      } else if (data.hourlyRateUsdMaxCents < data.hourlyRateUsdCents) {
        ctx.addIssue({
          code: "custom",
          path: ["hourlyRateUsdMaxCents"],
          message: "Maximum USD hourly rate must be at least the minimum.",
        });
      }
    }
  });

export const applicantEmailSchema = z
  .object({
    subject: z
      .string()
      .trim()
      .min(3, "Enter an email subject.")
      .max(200, "Keep the subject under 200 characters."),
    body: z
      .string()
      .trim()
      .min(10, "Write a brief message to the applicant.")
      .max(6000, "Keep the message under 6,000 characters."),
  })
  .strict();

export const applicantEmailDraftSchema = z
  .object({
    notes: z
      .string()
      .trim()
      .min(3, "Add a short instruction for the draft.")
      .max(1500),
    status: z.enum(applicationStatuses).optional(),
  })
  .strict();

export const sendApplicantEmailSchema = applicantEmailSchema.extend({
  status: z.enum(applicationStatuses).optional(),
  requestId: z.uuid().optional(),
});

export const consentDecisionSchema = z
  .object({
    decision: z.enum(["opted_in", "withdrawn"]),
    privacyNoticeVersion: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const verifyEmailConfirmSchema = z
  .object({
    token: z.string().trim().min(16, "Invalid verification token.").max(256),
  })
  .strict();

export const emailedApplicationIntakeSchema = z
  .object({
    externalMessageRef: z.string().trim().min(2).max(160),
    senderEmail: z.email("Enter a valid sender email.").trim().toLowerCase().max(254),
    claimedName: z.string().trim().min(2).max(120),
    claimedPhone: z
      .string()
      .trim()
      .max(30)
      .refine((v) => !v || /^[+\d\s().-]{7,30}$/.test(v), "Enter a valid phone number.")
      .default(""),
    jobId: z.string().trim().min(1).max(80),
    submittedResumeRef: z
      .string()
      .trim()
      .min(3)
      .max(500)
      .refine(
        (v) =>
          /^https:\/\/[a-z0-9.-]+\/[^\s]+$/i.test(v) ||
          /^local-fixture:\/\/[a-z0-9/_.-]+$/i.test(v),
        "Use a valid private storage or local fixture resume reference.",
      ),
    submittedResumeName: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .refine((v) => /\.(pdf|docx)$/i.test(v), "Only PDF and DOCX resume names are accepted."),
  })
  .strict();

export const resolveEmailedApplicationSchema = z
  .object({
    applicantId: z.string().trim().min(1).max(80),
    manualReviewConfirmed: z.boolean().default(false),
  })
  .strict();

export const eligibilityBatchQuerySchema = z
  .object({
    applicantIds: z
      .array(z.string().trim().min(1).max(80))
      .min(1)
      .max(50),
  })
  .strict();

export const offerSessionRequestSchema = z
  .object({
    offerId: z.string().trim().min(2).max(120),
  })
  .strict();
