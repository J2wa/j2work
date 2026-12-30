import test from "node:test";
import assert from "node:assert/strict";
import { resolveApplicationAction } from "../lib/application-action";
import {
  classifyOpportunity,
  extractEligibleCountry,
  extractLanguages,
  extractMaterialConditions,
  formatCleanLocation,
  formatCompensationSummary,
  isSupplierOpportunity,
  oneSentenceSummary,
} from "../lib/role-metadata";
import { defaultForm } from "../lib/intake";

const baseInput = {
  jobId: "job-123",
  title: "English–Tagalog Language Evaluator",
  adaptive: false,
  isSupplier: false,
  applied: false,
  signedIn: true,
  resumeRequired: true,
  resumeReady: true,
  hasDraft: false,
  surface: "card" as const,
};

test("resolveApplicationAction covers all 9 applicant states with matching accessible labels", () => {
  // 1. Signed out
  const signedOut = resolveApplicationAction({ ...baseInput, signedIn: false });
  assert.equal(signedOut.state, "signed_out");
  assert.equal(signedOut.label, "Sign in to apply");
  assert.ok(signedOut.accessibleLabel.startsWith(signedOut.label));
  assert.equal(signedOut.href, "/login?next=%2Fcareers%2Fjobs%2Fjob-123");

  // 2. Required résumé missing
  const missingResume = resolveApplicationAction({
    ...baseInput,
    resumeReady: false,
  });
  assert.equal(missingResume.state, "resume_missing");
  assert.equal(missingResume.label, "Add résumé");
  assert.ok(missingResume.accessibleLabel.startsWith(missingResume.label));
  assert.equal(missingResume.href, "/onboarding?next=%2Fcareers%2Fjobs%2Fjob-123");

  // 3. Saved résumé ready on card opens review modal (never direct submit)
  const readyCard = resolveApplicationAction(baseInput);
  assert.equal(readyCard.state, "resume_ready");
  assert.equal(readyCard.label, "Review application");
  assert.equal(readyCard.actionType, "review_modal");
  assert.ok(readyCard.accessibleLabel.startsWith(readyCard.label));

  // 4. Project questions required (adaptive without draft)
  const project = resolveApplicationAction({
    ...baseInput,
    adaptive: true,
    resumeRequired: false,
    resumeReady: false,
  });
  assert.equal(project.state, "project_questions");
  assert.equal(project.label, "Start application");
  assert.equal(project.href, "/careers/jobs/job-123/apply");
  assert.ok(project.accessibleLabel.startsWith(project.label));

  // 5. Valid draft available
  const draft = resolveApplicationAction({
    ...baseInput,
    adaptive: true,
    hasDraft: true,
    resumeRequired: false,
    resumeReady: false,
  });
  assert.equal(draft.state, "draft_available");
  assert.equal(draft.label, "Continue application");
  assert.equal(draft.href, "/careers/jobs/job-123/apply");
  assert.ok(draft.accessibleLabel.startsWith(draft.label));

  // 6. Assessment blocks submission
  const assessment = resolveApplicationAction({
    ...baseInput,
    adaptive: true,
    assessmentTrack: "speech_vla",
    assessmentPassed: false,
  });
  assert.equal(assessment.state, "assessment_required");
  assert.equal(assessment.label, "Take required assessment");
  assert.ok(assessment.href?.includes("/calibration?domain=speech_vla&next="));
  assert.ok(assessment.accessibleLabel.startsWith(assessment.label));

  // 7. Ready for final submission on detail surface
  const detail = resolveApplicationAction({ ...baseInput, surface: "detail" });
  assert.equal(detail.state, "ready_to_submit");
  assert.equal(detail.label, "Submit application");
  assert.equal(detail.actionType, "submit");
  assert.ok(detail.accessibleLabel.startsWith(detail.label));

  // 8. Already submitted opens receipt anchor
  const submitted = resolveApplicationAction({
    ...baseInput,
    applied: true,
    applicationId: "app-42",
  });
  assert.equal(submitted.state, "submitted");
  assert.equal(submitted.label, "View application");
  assert.equal(submitted.href, "/careers/applications#app-app-42");
  assert.ok(submitted.accessibleLabel.startsWith(submitted.label));

  // 9. Supplier opportunity
  const supplier = resolveApplicationAction({
    ...baseInput,
    isSupplier: true,
    title: "Audio Dataset Licensing Partner",
  });
  assert.equal(supplier.state, "supplier");
  assert.equal(supplier.label, "Send an inquiry");
  assert.equal(supplier.href, "/careers/jobs/job-123#apply-panel");
  assert.ok(supplier.accessibleLabel.startsWith(supplier.label));
});

test("classifyOpportunity distinguishes supplier, audition, talent pool, hiring now, and never infers hiring now from active alone", () => {
  assert.equal(
    isSupplierOpportunity({
      title: "Data Supplier & Rights Holder Inquiry",
      summary: "For organizations licensing proprietary speech corpora.",
    }),
    true,
  );
  assert.equal(
    classifyOpportunity({
      title: "Data Supplier & Rights Holder Inquiry",
      department: "Partnerships",
      roleType: "Licensing",
      summary: "For organizations licensing speech recordings.",
    }).label,
    "Supplier inquiry",
  );
  assert.equal(
    classifyOpportunity({
      title: "Tagalog Voice Audition",
      summary: "Submit a short voice test sample.",
    }).label,
    "Audition",
  );
  assert.equal(
    classifyOpportunity({
      title: "English–Tagalog Language Evaluator",
      department: "Language",
      roleType: "Evaluator",
      summary: "Join our future project pool for bilingual evaluations.",
    }).label,
    "Future project pool",
  );
  assert.equal(
    classifyOpportunity({
      title: "QA Specialist",
      isUrgent: true,
    }).label,
    "Hiring now",
  );
  const plainActive = classifyOpportunity({
    title: "Language Reviewer",
    department: "Language",
    roleType: "Reviewer",
    summary: "Review translations carefully.",
    isUrgent: false,
  });
  assert.equal(plainActive.category, "open_role");
  assert.notEqual(plainActive.label, "Hiring now");
});

test("formatCompensationSummary preserves exact hourly strings, extracts non-hourly units, and uses honest fallbacks", () => {
  const hourly = formatCompensationSummary({
    hourlyRatePhpCents: 25050,
    hourlyRateUsdCents: 500,
    title: "QA Lead",
  });
  assert.equal(hourly.primary, "₱250.50/hr");
  assert.equal(hourly.secondary, "$5/hr");
  assert.equal(hourly.hasHourlyRate, true);

  const range = formatCompensationSummary({
    hourlyRatePhpCents: null,
    hourlyRateUsdCents: 700,
    hourlyRateUsdMaxCents: 900,
    title: "Model Evaluator",
  });
  assert.equal(range.primary, "$7–$9/hr");
  assert.equal(range.basis, "hourly");

  const perRecording = formatCompensationSummary({
    hourlyRatePhpCents: null,
    hourlyRateUsdCents: null,
    summary: "Compensation is PHP 250 per accepted recording.",
  });
  assert.equal(perRecording.basis, "project");
  assert.equal(perRecording.hasHourlyRate, false);
  assert.equal(perRecording.primary, "PHP 250 per accepted recording");

  const pending = formatCompensationSummary({
    hourlyRatePhpCents: null,
    hourlyRateUsdCents: null,
    title: "English–Tagalog Language Evaluator",
    summary: "Review translations and AI responses.",
  });
  assert.equal(pending.basis, "pending");
  assert.equal(pending.primary, null);
  assert.equal(
    pending.fallback,
    "Payment terms are shared before you accept an assignment.",
  );

  const supplierPending = formatCompensationSummary({
    hourlyRatePhpCents: null,
    hourlyRateUsdCents: null,
    title: "Voice Data Supplier Inquiry",
    summary: "For organizations and rights holders.",
  });
  assert.equal(supplierPending.fallback, "Licensing terms are discussed upon inquiry.");
});

test("extractLanguages, extractEligibleCountry, and formatCleanLocation separate location from language", () => {
  const job = {
    title: "English–Tagalog Language Evaluator",
    location: "Philippines (Tagalog/English Remote)",
    remote: true,
    summary: "Review Tagalog and English outputs.",
  };
  assert.deepEqual(extractLanguages(job), ["Tagalog", "English"]);
  assert.equal(extractEligibleCountry(job), "Philippines");
  assert.equal(formatCleanLocation(job.location, job.remote), "Philippines · Remote");
});

test("oneSentenceSummary and extractMaterialConditions surface key disclosures concisely", () => {
  const summary = oneSentenceSummary(
    "Review translations and AI responses for meaning, fluency and local usage. Payment terms are confirmed later.",
  );
  assert.equal(
    summary,
    "Review translations and AI responses for meaning, fluency and local usage.",
  );

  const spec = {
    ...defaultForm("voice"),
    equipment: "USB microphone and quiet room",
    eligibility: "Must reside in the Philippines",
    assessment: "speech_vla" as const,
    deadline: "2027-01-15",
    resume: "none" as const,
  };
  const conditions = extractMaterialConditions({
    title: "Two-Person Speech Recording",
    summary: "Unpaid audition required. Recording rights granted for AI training.",
    description: "Work with a conversation partner.",
    intakeForm: spec,
  });
  const kinds = new Set(conditions.map((c) => c.kind));
  assert.ok(kinds.has("audition"));
  assert.ok(kinds.has("rights"));
  assert.ok(kinds.has("partner"));
  assert.ok(kinds.has("location"));
  assert.ok(kinds.has("equipment"));
  assert.ok(kinds.has("assessment"));
  assert.ok(kinds.has("deadline"));
  assert.ok(kinds.has("resume"));
});
