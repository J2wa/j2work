import assert from "node:assert/strict";
import test from "node:test";
import {
  auditJobBeforePublish,
  findExpiringActiveJobs,
  hasCustomIntakeForm,
  summarizeBatchOnboardingOutcome,
  summarizeSpecialistBench,
} from "../lib/admin-helpers";
import { defaultForm } from "../lib/intake";

test("summarizeSpecialistBench separates active domains and collapses zeros", () => {
  const result = summarizeSpecialistBench(
    { medical: 3, legal: 0, vlm_finance: 0, speech_vla: 0 },
    [
      { key: "medical", shortTitle: "Medical" },
      { key: "legal", shortTitle: "Legal" },
      { key: "vlm_finance", shortTitle: "VLM / Finance" },
      { key: "speech_vla", shortTitle: "Speech / VLA" },
    ],
  );
  assert.deepEqual(result.activeDomains, [
    { key: "medical", shortTitle: "Medical", count: 3 },
  ]);
  assert.equal(result.emptyDomains.length, 3);
  assert.equal(
    result.emptySummary,
    "0 pod-ready in Legal, VLM / Finance, and Speech / VLA",
  );

  const allActive = summarizeSpecialistBench(
    { medical: 1 },
    [{ key: "medical", shortTitle: "Medical" }],
  );
  assert.equal(allActive.emptySummary, null);
});

test("findExpiringActiveJobs flags expired and soon-closing Manila deadlines", () => {
  const now = new Date("2026-12-30T04:00:00Z"); // 2026-12-30 in Asia/Manila
  const expiredForm = { ...defaultForm("ai"), deadline: "2026-12-28" };
  const soonForm = { ...defaultForm("ai"), deadline: "2027-01-03" };
  const laterForm = { ...defaultForm("ai"), deadline: "2027-02-01" };
  const summary = findExpiringActiveJobs(
    [
      { id: "1", title: "Expired Role", intakeForm: expiredForm },
      { id: "2", title: "Soon Role", intakeForm: soonForm },
      { id: "3", title: "Later Role", intakeForm: laterForm },
      { id: "4", title: "No Deadline Role", intakeForm: null },
    ],
    now,
    7,
  );
  assert.deepEqual(
    summary.expired.map((j) => j.id),
    ["1"],
  );
  assert.deepEqual(
    summary.expiringSoon.map((j) => ({ id: j.id, daysRemaining: j.daysRemaining })),
    [{ id: "2", daysRemaining: 4 }],
  );
});

test("hasCustomIntakeForm detects deviations from pathway defaults", () => {
  assert.equal(hasCustomIntakeForm(null), false);
  assert.equal(hasCustomIntakeForm(defaultForm("voice")), false);
  assert.equal(
    hasCustomIntakeForm({
      ...defaultForm("voice"),
      questions: [{ label: "Do you have a USB mic?", required: true }],
    }),
    true,
  );
  assert.equal(
    hasCustomIntakeForm({ ...defaultForm("ai"), deadline: "2027-01-15" }),
    true,
  );
});

test("auditJobBeforePublish flags missing pay, expired deadline, ambiguous dates, and broken artwork", () => {
  const now = new Date("2026-12-30T04:00:00Z");
  const warnings = auditJobBeforePublish(
    {
      title: "Voice Actor",
      summary: "Submit your recording by Friday.",
      description: "Final selection wraps on Jan 15.",
      requirements: "Quiet room.",
      headerImageUrl: "https://example.com/broken.png",
      hourlyRatePhpCents: null,
      hourlyRateUsdCents: null,
      intakeForm: { ...defaultForm("voice"), deadline: "2026-12-20" },
    },
    "error",
    now,
  );
  const codes = warnings.map((w) => w.code);
  assert.ok(codes.includes("broken_artwork"));
  assert.ok(codes.includes("missing_compensation"));
  assert.ok(codes.includes("expired_deadline"));
  assert.ok(codes.includes("ambiguous_date"));

  const clean = auditJobBeforePublish(
    {
      title: "Tagalog Evaluator",
      summary: "Evaluate model responses for accuracy.",
      description: "Remote project work with clear guidelines. Starts Jan 15, 2027 PHT.",
      requirements: "Fluent in Tagalog and English.",
      headerImageUrl: "https://example.com/ok.png",
      hourlyRatePhpCents: 25000,
      hourlyRateUsdCents: null,
      intakeForm: { ...defaultForm("ai"), deadline: "2027-01-20" },
    },
    "loaded",
    now,
  );
  assert.equal(clean.length, 0);
});

test("summarizeBatchOnboardingOutcome groups skipped duplicates and individual failures", () => {
  const clean = summarizeBatchOnboardingOutcome(
    {
      invited: 2,
      assignedExisting: 0,
      agreementRequested: 0,
      failed: 0,
      results: [
        { applicantId: "a1", status: "invited", mailState: "sent" },
        { applicantId: "a2", status: "invited", mailState: "sent" },
      ],
    },
    [
      { applicantId: "a1", applicantName: "Ana", applicationId: "app1" },
      { applicantId: "a2", applicantName: "Ben", applicationId: "app2" },
    ],
    [],
  );
  assert.equal(clean.hasIssues, false);
  assert.equal(clean.succeededCount, 2);

  const mixed = summarizeBatchOnboardingOutcome(
    {
      invited: 1,
      failed: 1,
      results: [
        { applicantId: "a1", status: "invited", mailState: "sent" },
        {
          applicantId: "a2",
          status: "invited",
          mailState: "failed",
          mailError: "SMTP timeout",
        },
      ],
    },
    [
      { applicantId: "a1", applicantName: "Ana", applicationId: "app1" },
      { applicantId: "a2", applicantName: "Ben", applicationId: "app2" },
    ],
    [
      {
        applicantId: "a3",
        fullName: "Cara",
        blockers: ["duplicate_active_onboarding"],
      },
    ],
  );
  assert.equal(mixed.hasIssues, true);
  assert.equal(mixed.skipped.length, 1);
  assert.equal(mixed.skipped[0].applicantName, "Cara");
  assert.equal(mixed.failed.length, 1);
  assert.equal(mixed.failed[0].applicantId, "a2");
  assert.equal(mixed.failed[0].reason, "SMTP timeout");
});
