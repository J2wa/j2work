import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/sqlite-core";
import { relations, sql } from "drizzle-orm";
import { settings } from "../validation";
import {
  CALIBRATION_ATTEMPT_STATUSES,
  CALIBRATION_DOMAINS,
  QUALITY_TIERS,
  SHIFT_AVAILABILITIES,
} from "../calibration-catalog";
const time = (name: string) => integer(name, { mode: "timestamp_ms" });
export const user = sqliteTable(
  "applicants",
  {
    id: text("id").primaryKey(),
    name: text("full_name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: integer("email_verified", { mode: "boolean" })
      .notNull()
      .default(false),
    image: text("image"),
    role: text("role").notNull().default("user"),
    banned: integer("banned", { mode: "boolean" }).notNull().default(false),
    banReason: text("ban_reason"),
    banExpires: time("ban_expires"),
    phone: text("phone").notNull().default(""),
    preferredWorkSetting: text("preferred_work_setting", {
      enum: settings,
    }).notNull(),
    referredBy: text("referred_by").notNull().default(""),
    resumeUrl: text("resume_url"),
    resumeName: text("resume_name"),
    talentPoolOptIn: integer("talent_pool_opt_in", { mode: "boolean" })
      .notNull()
      .default(false),
    interestedRoles: text("interested_roles").notNull().default("[]"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (t) => [
    check(
      "valid_work_setting",
      sql`${t.preferredWorkSetting} in ('Full-Time','Part-Time','Project-Basis')`,
    ),
  ],
);
export const session = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expiresAt: time("expires_at").notNull(),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    impersonatedBy: text("impersonated_by"),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);
export const account = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: time("access_token_expires_at"),
    refreshTokenExpiresAt: time("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);
export const verification = sqliteTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: time("expires_at").notNull(),
  createdAt: time("created_at").notNull(),
  updatedAt: time("updated_at").notNull(),
});
export const rateLimit = sqliteTable("rate_limits", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: integer("last_request").notNull(),
});
export const jobs = sqliteTable(
  "jobs",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    department: text("department").notNull(),
    roleType: text("role_type").notNull(),
    workSetting: text("work_setting", { enum: settings }).notNull(),
    location: text("location").notNull(),
    remote: integer("remote", { mode: "boolean" }).notNull().default(true),
    headerImageUrl: text("header_image_url"),
    hourlyRatePhpCents: integer("hourly_rate_php_cents"),
    hourlyRatePhpMaxCents: integer("hourly_rate_php_max_cents"),
    hourlyRateUsdCents: integer("hourly_rate_usd_cents"),
    hourlyRateUsdMaxCents: integer("hourly_rate_usd_max_cents"),
    summary: text("summary").notNull(),
    description: text("description").notNull(),
    requirements: text("requirements").notNull(),
    isUrgent: integer("is_urgent", { mode: "boolean" }).notNull().default(false),
    isActive: integer("is_active", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: time("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index("jobs_active_idx").on(t.isActive)],
);
export const applications = sqliteTable(
  "applications",
  {
    id: text("id").primaryKey(),
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    jobId: text("job_id")
      .notNull()
      .references(() => jobs.id),
    status: text("status", {
      enum: ["submitted", "reviewing", "shortlisted", "hired", "not_selected"],
    })
      .notNull()
      .default("submitted"),
    coverNote: text("cover_note").notNull().default(""),
    resumeUrl: text("resume_url").notNull(),
    submittedAt: time("submitted_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    uniqueIndex("one_application_per_job").on(t.applicantId, t.jobId),
    index("application_job_idx").on(t.jobId),
  ],
);
export const uploads = sqliteTable("resume_uploads", {
  id: text("id").primaryKey(),
  applicantId: text("applicant_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  pathname: text("pathname").notNull().unique(),
  filename: text("filename").notNull(),
  expiresAt: time("expires_at").notNull(),
  completedAt: time("completed_at"),
});
export const userRelations = relations(user, ({ one, many }) => ({
  applications: many(applications),
  sessions: many(session),
  accounts: many(account),
  specialistProfile: one(specialistProfiles, {
    fields: [user.id],
    references: [specialistProfiles.applicantId],
  }),
  calibrationAttempts: many(calibrationAttempts),
}));
export const applicationRelations = relations(applications, ({ one }) => ({
  applicant: one(user, {
    fields: [applications.applicantId],
    references: [user.id],
  }),
  job: one(jobs, { fields: [applications.jobId], references: [jobs.id] }),
}));
export const jobRelations = relations(jobs, ({ many }) => ({
  applications: many(applications),
}));
export type Job = typeof jobs.$inferSelect;

// One durable recruitment notification per successfully stored application.
export const applicationEmails = sqliteTable("application_emails", {
  applicationId: text("application_id")
    .primaryKey()
    .references(() => applications.id, { onDelete: "cascade" }),
  state: text("state", {
    enum: ["pending", "sending", "sent", "failed", "needs_review"],
  })
    .notNull()
    .default("pending"),
  payload: text("payload"),
  attempts: integer("attempts").notNull().default(0),
  firstAttemptAt: time("first_attempt_at"),
  lastAttemptAt: time("last_attempt_at"),
  sentAt: time("sent_at"),
  providerId: text("provider_id"),
  errorCode: text("error_code"),
});

export const applicantEmailHistory = sqliteTable(
  "applicant_email_history",
  {
    id: text("id").primaryKey(),
    applicationId: text("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    status: text("status", {
      enum: ["submitted", "reviewing", "shortlisted", "hired", "not_selected"],
    }).notNull(),
    subject: text("subject").notNull(),
    payloadHash: text("payload_hash").notNull(),
    startedAt: time("started_at").notNull(),
    sentAt: time("sent_at"),
    providerId: text("provider_id"),
  },
  (t) => [
    index("applicant_email_history_application_idx").on(t.applicationId, t.sentAt),
  ],
);

export const domainSpecialists = sqliteTable(
  "domain_specialists",
  {
    id: text("id").primaryKey(),
    fullName: text("full_name").notNull(),
    email: text("email").notNull().unique(),
    primaryDomain: text("primary_domain").notNull(),
    specialtyDetails: text("specialty_details").notNull(),
    yearsExperience: text("years_experience").notNull(),
    highestCredential: text("highest_credential").notNull().default(""),
    preferredWorkSetting: text("preferred_work_setting", { enum: settings })
      .notNull()
      .default("Project-Basis"),
    portfolioUrl: text("portfolio_url").notNull().default(""),
    availabilityNotes: text("availability_notes").notNull().default(""),
    createdAt: time("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: time("updated_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index("specialists_domain_idx").on(t.primaryDomain)],
);
export type DomainSpecialist = typeof domainSpecialists.$inferSelect;

export const specialistProfiles = sqliteTable(
  "specialist_profiles",
  {
    id: text("id").primaryKey(),
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    primaryDomain: text("primary_domain", {
      enum: CALIBRATION_DOMAINS,
    }).notNull(),
    qualityTier: text("quality_tier", {
      enum: QUALITY_TIERS,
    })
      .notNull()
      .default("applicant"),
    credentialType: text("credential_type"),
    credentialVerified: integer("credential_verified", { mode: "boolean" })
      .notNull()
      .default(false),
    ndaSigned: integer("nda_signed", { mode: "boolean" })
      .notNull()
      .default(false),
    shiftAvailability: text("shift_availability", {
      enum: SHIFT_AVAILABILITIES,
    })
      .notNull()
      .default("manila_overnight"),
    calibrationScore: integer("calibration_score"),
    iaaScore: integer("iaa_score"),
    podReady: integer("pod_ready", { mode: "boolean" })
      .notNull()
      .default(false),
    reviewerNotes: text("reviewer_notes"),
    updatedAt: time("updated_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    uniqueIndex("specialist_profiles_applicant_idx").on(t.applicantId),
    index("specialist_profiles_domain_tier_idx").on(
      t.primaryDomain,
      t.qualityTier,
    ),
    index("specialist_profiles_pod_ready_idx").on(
      t.podReady,
      t.shiftAvailability,
    ),
  ],
);

export const calibrationAttempts = sqliteTable(
  "calibration_attempts",
  {
    id: text("id").primaryKey(),
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    domain: text("domain", {
      enum: CALIBRATION_DOMAINS,
    }).notNull(),
    objectiveScore: integer("objective_score").notNull(),
    maxScore: integer("max_score").notNull(),
    answersJson: text("answers_json").notNull(),
    rationaleText: text("rationale_text").notNull(),
    status: text("status", {
      enum: CALIBRATION_ATTEMPT_STATUSES,
    })
      .notNull()
      .default("submitted"),
    reviewedBy: text("reviewed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    reviewedAt: time("reviewed_at"),
    createdAt: time("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    index("calibration_attempts_applicant_idx").on(t.applicantId, t.createdAt),
    index("calibration_attempts_domain_status_idx").on(t.domain, t.status),
  ],
);

export const specialistProfileRelations = relations(
  specialistProfiles,
  ({ one }) => ({
    applicant: one(user, {
      fields: [specialistProfiles.applicantId],
      references: [user.id],
    }),
  }),
);

export const calibrationAttemptRelations = relations(
  calibrationAttempts,
  ({ one }) => ({
    applicant: one(user, {
      fields: [calibrationAttempts.applicantId],
      references: [user.id],
    }),
    reviewer: one(user, {
      fields: [calibrationAttempts.reviewedBy],
      references: [user.id],
    }),
  }),
);

export type SpecialistProfile = typeof specialistProfiles.$inferSelect;
export type CalibrationAttempt = typeof calibrationAttempts.$inferSelect;
