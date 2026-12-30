import assert from "node:assert/strict";
import test from "node:test";
import { funnelEventSchema } from "../lib/analytics";
import { describeApplicationStatus } from "../lib/applicant-portal";
import {
  classifyOpportunity,
  extractEligibleCountry,
  extractLanguages,
  formatCleanLocation,
  formatCompensationSummary,
  formatLanguagesSummary,
  isSupplierOpportunity,
} from "../lib/role-metadata";

test("structured job metadata overrides heuristic detection", () => {
  const explicitPool = classifyOpportunity({
    title: "Urgent Data Partner Role",
    opportunityType: "future_project_pool",
    isUrgent: true,
  });
  assert.equal(explicitPool.category, "talent_pool");
  assert.equal(explicitPool.label, "Future project pool");
  assert.equal(
    isSupplierOpportunity({
      title: "Data Licensing Partner",
      opportunityType: "hiring_now",
    }),
    false,
  );
  assert.equal(
    isSupplierOpportunity({
      title: "Audio Reviewer",
      opportunityType: "supplier_inquiry",
    }),
    true,
  );

  const comp = formatCompensationSummary({
    title: "Voice Contributor",
    hourlyRatePhpCents: null,
    hourlyRateUsdCents: null,
    payUnit: "per_accepted_recording",
    paySummaryNote: "PHP 400 per accepted recording",
  });
  assert.equal(comp.basis, "project");
  assert.equal(comp.primary, "PHP 400 per accepted recording");

  const unitOnly = formatCompensationSummary({
    title: "Video Contributor",
    hourlyRatePhpCents: null,
    hourlyRateUsdCents: null,
    payUnit: "per_audio_hour",
  });
  assert.equal(unitOnly.primary, "Paid per finished audio hour");

  const pending = formatCompensationSummary({
    title: "Evaluator",
    hourlyRatePhpCents: null,
    hourlyRateUsdCents: null,
    payUnit: "pending",
    paySummaryNote: "Rate shared before contract.",
  });
  assert.equal(pending.basis, "pending");
  assert.equal(pending.fallback, "Rate shared before contract.");

  assert.equal(
    extractEligibleCountry({
      location: "Global (Remote)",
      eligibleCountry: "Philippines",
    }),
    "Philippines",
  );
  assert.deepEqual(
    extractLanguages({
      location: "Philippines",
      title: "Evaluator",
      languagesText: "English, Tagalog, Cebuano",
    }),
    ["English", "Tagalog", "Cebuano"],
  );
});

test("card formatting keeps long pay prose muted, deduplicates regions, and summarizes long language lists", () => {
  const longNote =
    "Commercial rates and payment terms are negotiated per project and accepted effective recording hour before a written assignment is agreed.";
  const supplierProse = formatCompensationSummary({
    title: "Global Speech Recording Partners & Studios",
    opportunityType: "supplier_inquiry",
    hourlyRatePhpCents: null,
    hourlyRateUsdCents: null,
    paySummaryNote: longNote,
  });
  assert.equal(supplierProse.basis, "pending");
  assert.equal(supplierProse.primary, null);
  assert.equal(supplierProse.fallback, longNote);

  const unitWithLongNote = formatCompensationSummary({
    title: "Global Speech Recording Partners & Studios",
    opportunityType: "supplier_inquiry",
    hourlyRatePhpCents: null,
    hourlyRateUsdCents: null,
    payUnit: "per_project",
    paySummaryNote: longNote,
  });
  assert.equal(unitWithLongNote.basis, "project");
  assert.equal(unitWithLongNote.primary, "Paid per project");
  assert.equal(unitWithLongNote.fallback, longNote);

  assert.equal(formatCleanLocation("Worldwide / Global", true), "Global · Remote");
  assert.equal(formatCleanLocation("Worldwide Global", true), "Global · Remote");
  assert.equal(
    formatCleanLocation("Southeast / East Asian languages", true),
    "Southeast & East Asia · Remote",
  );
  assert.equal(
    formatCleanLocation("Philippines (Tagalog/English Remote)", true),
    "Philippines · Remote",
  );

  const manyLanguagesJob = {
    languagesText:
      "All languages, dialects, English, Spanish, Portuguese, French, German, Italian",
  };
  const extracted = extractLanguages(manyLanguagesJob);
  assert.equal(extracted.includes("All languages"), false);
  assert.equal(extracted.includes("dialects"), false);
  assert.deepEqual(extracted, [
    "English",
    "Spanish",
    "Portuguese",
    "French",
    "German",
    "Italian",
  ]);
  assert.equal(
    formatLanguagesSummary(manyLanguagesJob, 4),
    "All languages & dialects",
  );

  assert.equal(
    formatLanguagesSummary(
      {
        languagesText: "English, Spanish, Portuguese, French, German, Italian",
      },
      4,
    ),
    "English, Spanish, Portuguese, French +2 more",
  );
});

test("describeApplicationStatus merges and deduplicates recorded activity events", () => {
  const result = describeApplicationStatus(
    "reviewing",
    "2026-12-20T08:00:00.000Z",
    null,
    null,
    [
      { label: "Application submitted", dateIso: "2026-12-20T08:00:10.000Z" },
      { label: "Status updated to Under review", dateIso: "2026-12-21T09:15:00.000Z" },
      { label: "Message sent from recruitment", dateIso: "2026-12-22T10:30:00.000Z" },
    ],
  );
  assert.equal(result.timeline.length, 3);
  assert.equal(result.timeline[0].label, "Application submitted");
  assert.equal(result.timeline[1].label, "Status updated to Under review");
  assert.equal(result.timeline[2].label, "Message sent from recruitment");
  assert.equal(result.latestDateIso, "2026-12-22T10:30:00.000Z");
});

test("funnelEventSchema accepts valid anonymous events and strictly rejects PII keys", () => {
  const ok = funnelEventSchema.safeParse({
    eventName: "role_view",
    deviceClass: "mobile",
    flowType: "project",
    stepIndex: 1,
    jobId: "job-123",
  });
  assert.equal(ok.success, true);

  for (const extra of [
    { email: "a@example.com" },
    { name: "Maria" },
    { text: "free text" },
    { resumeName: "cv.pdf" },
  ]) {
    const bad = funnelEventSchema.safeParse({
      eventName: "role_view",
      deviceClass: "desktop",
      flowType: "standard",
      ...extra,
    });
    assert.equal(bad.success, false);
  }
});
