import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
  check,
  primaryKey,
} from "drizzle-orm/sqlite-core";
import { relations, sql } from "drizzle-orm";
import { settings } from "../validation";
import {
  CALIBRATION_ATTEMPT_STATUSES,
  CALIBRATION_DOMAINS,
  QUALITY_TIERS,
  SHIFT_AVAILABILITIES,
} from "../calibration-catalog";
import {
  PARTNER_INQUIRY_STATUSES,
  PARTNER_POD_SIZES,
  PARTNER_TIMELINES,
} from "../partner-inquiries";
import { WORKZONE_ACCOUNT_STATUSES } from "../workzone-account-status-shared";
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
    emailVerifiedAt: time("email_verified_at"),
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
    talentPoolConsentStatus: text("talent_pool_consent_status", {
      enum: ["opted_in", "withdrawn"],
    }),
    talentPoolConsentVersion: text("talent_pool_consent_version"),
    talentPoolConsentDecidedAt: time("talent_pool_consent_decided_at"),
    talentPoolWithdrawnAt: time("talent_pool_withdrawn_at"),
    interestedRoles: text("interested_roles").notNull().default("[]"),
    skillsJson: text("skills_json").notNull().default("[]"),
    languagesJson: text("languages_json").notNull().default("[]"),
    timeZone: text("time_zone").notNull().default(""),
    availableHoursPerWeek: integer("available_hours_per_week"),
    availabilityConfirmedAt: time("availability_confirmed_at"),
    eligibilitySequence: integer("eligibility_sequence").notNull().default(1),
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
    opportunityType: text("opportunity_type"),
    payUnit: text("pay_unit"),
    paySummaryNote: text("pay_summary_note"),
    eligibleCountry: text("eligible_country"),
    languagesText: text("languages_text"),
    summary: text("summary").notNull(),
    description: text("description").notNull(),
    intakeForm: text("intake_form",{mode:"json"}).$type<import("../intake").FormSpec>(),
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
    submittedAnswers: text("submitted_answers",{mode:"json"}).$type<import("../intake").Snapshot>(),
    coverNote: text("cover_note").notNull().default(""),
    resumeUrl: text("resume_url").notNull(),
    resumeVersionId: text("resume_version_id"),
    resumeName: text("resume_name"),
    intakeSource: text("intake_source", {
      enum: ["portal", "email_resolved"],
    })
      .notNull()
      .default("portal"),
    emailIntakeRef: text("email_intake_ref"),
    submittedAt: time("submitted_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    uniqueIndex("one_application_per_job").on(t.applicantId, t.jobId),
    index("application_job_idx").on(t.jobId),
  ],
);
export const applicationOnboardingConsent = sqliteTable(
  "application_onboarding_consent",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    applicationId: text("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
    applicantId: text("applicant_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    decision: text("decision", { enum: ["approved", "withdrawn"] }).notNull(),
    noticeVersion: text("notice_version").notNull(),
    decidedAt: time("decided_at").notNull(),
  },
  (t) => [
    index("application_onboarding_latest").on(t.applicationId, t.applicantId, t.id),
    check("application_onboarding_decision", sql`${t.decision} IN ('approved','withdrawn')`),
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

export const emailVerificationTokens = sqliteTable(
  "email_verification_tokens",
  {
    id: text("id").primaryKey(),
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: time("expires_at").notNull(),
    consumedAt: time("consumed_at"),
    createdAt: time("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    index("email_verification_tokens_applicant_idx").on(
      t.applicantId,
      t.createdAt,
    ),
  ],
);

export const mockEmailOutbox = sqliteTable(
  "mock_email_outbox",
  {
    id: text("id").primaryKey(),
    kind: text("kind", {
      enum: ["email_verification", "intake_invitation"],
    }).notNull(),
    applicantId: text("applicant_id").references(() => user.id, {
      onDelete: "set null",
    }),
    recipientEmail: text("recipient_email").notNull(),
    subject: text("subject").notNull(),
    verificationUrl: text("verification_url"),
    tokenPreview: text("token_preview"),
    status: text("status", {
      enum: ["prepared", "mock_delivered", "queued", "sent", "failed", "cancelled"],
    })
      .notNull()
      .default("mock_delivered"),
    cancelledAt: time("cancelled_at"),
    cancelReason: text("cancel_reason"),
    createdAt: time("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    index("mock_email_outbox_applicant_idx").on(t.applicantId, t.createdAt),
    index("mock_email_outbox_kind_status_idx").on(t.kind, t.status),
  ],
);

export const applicantConsentEvents = sqliteTable(
  "applicant_consent_events",
  {
    id: text("id").primaryKey(),
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    decision: text("decision", { enum: ["opted_in", "withdrawn"] }).notNull(),
    privacyNoticeVersion: text("privacy_notice_version").notNull(),
    decidedAt: time("decided_at")
      .notNull()
      .$defaultFn(() => new Date()),
    source: text("source", {
      enum: ["signup", "profile", "consent_api"],
    }).notNull(),
  },
  (t) => [
    index("applicant_consent_events_applicant_idx").on(
      t.applicantId,
      t.decidedAt,
    ),
  ],
);

export const talentPoolOutreachQueue = sqliteTable(
  "talent_pool_outreach_queue",
  {
    id: text("id").primaryKey(),
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    campaignRef: text("campaign_ref").notNull(),
    status: text("status", {
      enum: ["queued", "cancelled", "suppressed", "mock_sent"],
    })
      .notNull()
      .default("queued"),
    consentVersionAtQueue: text("consent_version_at_queue"),
    queuedAt: time("queued_at")
      .notNull()
      .$defaultFn(() => new Date()),
    cancelledAt: time("cancelled_at"),
    cancelReason: text("cancel_reason"),
  },
  (t) => [
    index("talent_pool_outreach_applicant_status_idx").on(
      t.applicantId,
      t.status,
    ),
  ],
);

export const careersOutboxEvents = sqliteTable(
  "careers_outbox_events",
  {
    id: text("id").primaryKey(),
    schemaVersion: text("schema_version").notNull().default("1.0"),
    source: text("source").notNull().default("aces-careers"),
    type: text("type").notNull(),
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    recordIdsJson: text("record_ids_json").notNull(),
    sequence: integer("sequence").notNull(),
    occurredAt: time("occurred_at")
      .notNull()
      .$defaultFn(() => new Date()),
    payloadJson: text("payload_json").notNull(),
  },
  (t) => [
    index("careers_outbox_events_applicant_seq_idx").on(
      t.applicantId,
      t.sequence,
    ),
    index("careers_outbox_events_type_idx").on(t.type, t.occurredAt),
  ],
);

export const resumeVersions = sqliteTable(
  "resume_versions",
  {
    id: text("id").primaryKey(),
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    resumeUrl: text("resume_url").notNull(),
    resumeName: text("resume_name").notNull(),
    sha256: text("sha256"),
    source: text("source", {
      enum: ["profile_upload", "email_attachment_ref"],
    })
      .notNull()
      .default("profile_upload"),
    createdAt: time("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    index("resume_versions_applicant_idx").on(t.applicantId, t.createdAt),
  ],
);

export const emailedApplicationIntakes = sqliteTable(
  "emailed_application_intakes",
  {
    id: text("id").primaryKey(),
    externalMessageRef: text("external_message_ref").notNull().unique(),
    senderEmailNormalized: text("sender_email_normalized").notNull(),
    claimedName: text("claimed_name").notNull(),
    claimedPhone: text("claimed_phone").notNull().default(""),
    jobId: text("job_id")
      .notNull()
      .references(() => jobs.id),
    submittedResumeRef: text("submitted_resume_ref").notNull(),
    submittedResumeName: text("submitted_resume_name").notNull(),
    status: text("status", {
      enum: [
        "pending",
        "manual_review",
        "resolved",
        "invitation_prepared",
        "rejected",
      ],
    })
      .notNull()
      .default("pending"),
    matchReason: text("match_reason"),
    candidateApplicantIdsJson: text("candidate_applicant_ids_json")
      .notNull()
      .default("[]"),
    resolvedApplicantId: text("resolved_applicant_id").references(
      () => user.id,
      { onDelete: "set null" },
    ),
    resolvedApplicationId: text("resolved_application_id").references(
      () => applications.id,
      { onDelete: "set null" },
    ),
    resolvedResumeVersionId: text("resolved_resume_version_id").references(
      () => resumeVersions.id,
      { onDelete: "set null" },
    ),
    preparedInvitationId: text("prepared_invitation_id"),
    reviewedByActorId: text("reviewed_by_actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    reviewedAt: time("reviewed_at"),
    createdAt: time("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    index("emailed_intakes_status_idx").on(t.status, t.createdAt),
    index("emailed_intakes_sender_idx").on(t.senderEmailNormalized),
  ],
);

export const intakeInvitations = sqliteTable(
  "intake_invitations",
  {
    id: text("id").primaryKey(),
    emailedIntakeId: text("emailed_intake_id").references(
      () => emailedApplicationIntakes.id,
      { onDelete: "set null" },
    ),
    targetEmail: text("target_email").notNull(),
    jobId: text("job_id").references(() => jobs.id, { onDelete: "set null" }),
    tokenHash: text("token_hash").notNull().unique(),
    intakeUrl: text("intake_url").notNull(),
    status: text("status", {
      enum: ["prepared", "consumed", "cancelled", "expired"],
    })
      .notNull()
      .default("prepared"),
    preparedByActorId: text("prepared_by_actor_id")
      .notNull()
      .references(() => user.id),
    expiresAt: time("expires_at").notNull(),
    createdAt: time("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    index("intake_invitations_email_idx").on(t.targetEmail, t.status),
  ],
);

export const recruiterAuditLog = sqliteTable(
  "recruiter_audit_log",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id),
    action: text("action").notNull(),
    recordId: text("record_id").notNull(),
    targetApplicantId: text("target_applicant_id"),
    outcome: text("outcome").notNull(),
    createdAt: time("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    index("recruiter_audit_log_actor_idx").on(t.actorId, t.createdAt),
    index("recruiter_audit_log_record_idx").on(t.recordId),
  ],
);

export const intakeDrafts = sqliteTable(
  "intake_drafts",
  {
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    scopeKey: text("scope_key").notNull(),
    specVersion: text("spec_version").notNull(),
    cardRevision: text("card_revision").notNull(),
    draftJson: text("draft_json").notNull(),
    updatedAt: time("updated_at").notNull(),
    expiresAt: time("expires_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.applicantId, t.scopeKey] }),
    index("idx_intake_drafts_expires_at").on(t.expiresAt),
  ],
);

export const applicationActivityEvents = sqliteTable(
  "application_activity_events",
  {
    id: text("id").primaryKey(),
    applicationId: text("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    label: text("label").notNull(),
    actorRole: text("actor_role").notNull(),
    createdAt: time("created_at").notNull(),
  },
  (t) => [
    index("idx_app_activity_app_created").on(t.applicationId, t.createdAt),
  ],
);

export const careersFunnelEvents = sqliteTable(
  "careers_funnel_events",
  {
    id: text("id").primaryKey(),
    eventName: text("event_name", {
      enum: [
        "role_view",
        "application_start",
        "application_step_exit",
        "application_submit",
        "upload_failure",
        "first_recruiter_review",
      ],
    }).notNull(),
    deviceClass: text("device_class", {
      enum: ["mobile", "desktop", "unknown"],
    }).notNull(),
    flowType: text("flow_type", {
      enum: ["standard", "project", "unknown"],
    }).notNull(),
    stepIndex: integer("step_index"),
    durationMs: integer("duration_ms"),
    jobId: text("job_id").references(() => jobs.id, { onDelete: "set null" }),
    createdAt: time("created_at").notNull(),
  },
  (t) => [
    index("idx_careers_funnel_event_created").on(t.eventName, t.createdAt),
  ],
);

export const domainExpertProofs = sqliteTable(
  "domain_expert_proofs",
  {
    id: text("id").primaryKey(),
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    domain: text("domain", {
      enum: CALIBRATION_DOMAINS,
    }).notNull(),
    credentialTitle: text("credential_title").notNull(),
    proofSummary: text("proof_summary").notNull(),
    supportingUrl: text("supporting_url").notNull().default(""),
    status: text("status", {
      enum: ["pending", "approved", "needs_revision", "rejected"],
    })
      .notNull()
      .default("pending"),
    reviewerNotes: text("reviewer_notes"),
    reviewedBy: text("reviewed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    reviewedAt: time("reviewed_at"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("domain_proofs_applicant_domain_uidx").on(
      t.applicantId,
      t.domain,
    ),
    index("domain_proofs_status_idx").on(t.status, t.updatedAt),
  ],
);

export type DomainExpertProof = typeof domainExpertProofs.$inferSelect;

export const domainExpertProofFiles = sqliteTable(
  "domain_expert_proof_files",
  {
    id: text("id").primaryKey(),
    proofId: text("proof_id")
      .notNull()
      .references(() => domainExpertProofs.id, { onDelete: "cascade" }),
    applicantId: text("applicant_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: time("created_at").notNull(),
  },
  (t) => [index("domain_proof_files_proof_idx").on(t.proofId)],
);

export type DomainExpertProofFile = typeof domainExpertProofFiles.$inferSelect;

export const partnerInquiries = sqliteTable(
  "partner_inquiries",
  {
    id: text("id").primaryKey(),
    companyName: text("company_name").notNull(),
    contactName: text("contact_name").notNull(),
    workEmail: text("work_email").notNull(),
    domainsJson: text("domains_json").notNull().default("[]"),
    podSize: text("pod_size", { enum: PARTNER_POD_SIZES }).notNull(),
    timeline: text("timeline", { enum: PARTNER_TIMELINES })
      .notNull()
      .default("this_month"),
    workflowNotes: text("workflow_notes").notNull().default(""),
    status: text("status", { enum: PARTNER_INQUIRY_STATUSES })
      .notNull()
      .default("new"),
    reviewerNotes: text("reviewer_notes"),
    reviewedBy: text("reviewed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    reviewedAt: time("reviewed_at"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (t) => [
    index("partner_inquiries_status_created_idx").on(t.status, t.createdAt),
  ],
);

export type PartnerInquiry = typeof partnerInquiries.$inferSelect;

export const workzoneAccountStatusCache = sqliteTable(
  "workzone_account_status_cache",
  {
    cacheKey: text("cache_key").primaryKey(),
    applicantId: text("applicant_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    normalizedEmail: text("normalized_email"),
    status: text("status", { enum: WORKZONE_ACCOUNT_STATUSES }).notNull(),
    reasonCode: text("reason_code").notNull(),
    verifiedBinding: integer("verified_binding", { mode: "boolean" })
      .notNull()
      .default(false),
    canOnboardNew: integer("can_onboard_new", { mode: "boolean" })
      .notNull()
      .default(false),
    canReviewExisting: integer("can_review_existing", { mode: "boolean" })
      .notNull()
      .default(false),
    workzoneAccountJson: text("workzone_account_json"),
    checkedBy: text("checked_by").references(() => user.id, {
      onDelete: "set null",
    }),
    checkedAt: time("checked_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (t) => [
    index("wz_account_cache_applicant_idx").on(t.applicantId),
    index("wz_account_cache_email_idx").on(t.normalizedEmail),
  ],
);

export type WorkzoneAccountStatusCacheRow =
  typeof workzoneAccountStatusCache.$inferSelect;



