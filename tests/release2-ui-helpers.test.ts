import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPreparationChecklist,
  parseStructuredDescription,
} from "../lib/role-metadata";
import {
  CANONICAL_SPECIALIST_DOMAINS,
  SPECIALIST_DOMAINS,
  normalizeSpecialistDomain,
} from "../lib/role-catalog";
import {
  describeApplicationStatus,
  describeWorkzoneTransition,
} from "../lib/applicant-portal";
import { defaultForm } from "../lib/intake";

test("parseStructuredDescription detects headings, bullets, and preserves inline examples verbatim", () => {
  const description = [
    "Task: Review bilingual translations for accuracy.",
    "",
    "Example:",
    'Prefer "paraan" for method and "daan" for road or way depending on context.',
    "",
    "Schedule",
    "- Flexible remote hours",
    "- Weekly quality syncs",
  ].join("\n");

  const sections = parseStructuredDescription(description);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].heading, "The task");
  assert.equal(
    sections[0].paragraphs[0],
    "Review bilingual translations for accuracy.",
  );
  assert.equal(sections[1].heading, "Example");
  assert.match(sections[1].paragraphs[0], /paraan/);
  assert.match(sections[1].paragraphs[0], /daan/);
  assert.equal(sections[2].heading, "Schedule");
  assert.deepEqual(sections[2].bullets, [
    "Flexible remote hours",
    "Weekly quality syncs",
  ]);
});

test("buildPreparationChecklist covers standard and adaptive roles with accurate item statuses", () => {
  const standardMissing = buildPreparationChecklist(
    { title: "QA Reviewer" },
    { jobId: "j1", signedIn: true, resumeReady: false },
  );
  assert.equal(standardMissing.length, 1);
  assert.equal(standardMissing[0].status, "required");
  assert.equal(standardMissing[0].actionLabel, "Add résumé");

  const spec = {
    ...defaultForm("voice"),
    resume: "none" as const,
    sample: "recommended" as const,
    credentials: "optional" as const,
    assessment: "speech_vla" as const,
  };
  const adaptiveChecklist = buildPreparationChecklist(
    { title: "Voice Contributor", intakeForm: spec },
    {
      jobId: "j2",
      signedIn: true,
      resumeReady: false,
      passedDomains: ["speech_vla"],
      hasSample: true,
      hasCredentials: false,
    },
  );
  const byKey = Object.fromEntries(adaptiveChecklist.map((i) => [i.key, i]));
  assert.equal(byKey.resume.status, "not_requested");
  assert.equal(byKey.assessment.status, "completed");
  assert.equal(byKey.sample.status, "provided");
  assert.equal(byKey.credentials.status, "optional");
});

test("CANONICAL_SPECIALIST_DOMAINS deduplicates choices while staying valid against SPECIALIST_DOMAINS", () => {
  const allowed = new Set<string>(SPECIALIST_DOMAINS);
  assert.equal(
    new Set(CANONICAL_SPECIALIST_DOMAINS).size,
    CANONICAL_SPECIALIST_DOMAINS.length,
    "Canonical domain list must contain no duplicates",
  );
  for (const domain of CANONICAL_SPECIALIST_DOMAINS) {
    assert.ok(allowed.has(domain), `${domain} must remain in SPECIALIST_DOMAINS`);
  }
  assert.equal(
    normalizeSpecialistDomain("Law & Regulatory Compliance"),
    "Law & legal services",
  );
  assert.equal(
    normalizeSpecialistDomain("Medicine & healthcare"),
    "Medicine & Healthcare",
  );
  assert.equal(
    normalizeSpecialistDomain("Finance, Accounting & Economics"),
    "Finance & accounting",
  );
});

test("describeApplicationStatus uses recorded timestamps only and never implies shortlisted has an active link", () => {
  const shortlisted = describeApplicationStatus(
    "shortlisted",
    "2026-12-20T01:00:00.000Z",
    null,
    null,
  );
  assert.equal(shortlisted.whoActsNext, "ACES recruitment");
  assert.match(shortlisted.explanation, /No ACES Workzone onboarding link/i);
  assert.equal(shortlisted.timeline.length, 1);

  const invited = describeApplicationStatus(
    "shortlisted",
    "2026-12-20T01:00:00.000Z",
    { status: "onboarding_invited", updatedAt: "2026-12-22T02:00:00.000Z" },
    "2026-12-21T03:00:00.000Z",
  );
  assert.equal(invited.whoActsNext, "You");
  assert.equal(invited.timeline.length, 3);
  assert.equal(invited.latestDateIso, "2026-12-22T02:00:00.000Z");
});

test("describeWorkzoneTransition gates the onboarding CTA strictly on real invitation states", () => {
  const shortlistedNoInvite = describeWorkzoneTransition(
    "shortlisted",
    null,
    "maria@example.com",
  );
  assert.equal(shortlistedNoInvite.state, "pending");
  assert.equal(shortlistedNoInvite.showAction, false);
  assert.match(shortlistedNoInvite.accountNote, /maria@example\.com/);

  const ready = describeWorkzoneTransition(
    "shortlisted",
    { status: "onboarding_invited", targetProjectName: "Eval Pod A" },
    "maria@example.com",
  );
  assert.equal(ready.state, "ready");
  assert.equal(ready.showAction, true);
  assert.equal(ready.actionLabel, "Open ACES Workzone");

  const active = describeWorkzoneTransition(
    "hired",
    { status: "active_assigned", targetProjectName: "Eval Pod A" },
    "maria@example.com",
  );
  assert.equal(active.state, "completed");
  assert.equal(active.showAction, true);

  const expiredInvite = describeWorkzoneTransition(
    "shortlisted",
    { status: "expired" },
    "maria@example.com",
  );
  assert.equal(expiredInvite.state, "needs_help");
  assert.equal(expiredInvite.showAction, false);
  assert.ok(expiredInvite.helpHref?.startsWith("mailto:"));
});
