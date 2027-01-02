import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import {
  getUnifiedTalentProfile,
  queryAdminTalentBench,
} from "../lib/admin-talent-bench";
import { resetDbForTest } from "../lib/db";
import * as schema from "../lib/db/schema";
import {
  buildApplicantPassport,
  formatClientBlindInitials,
  generatePassportNumber,
} from "../lib/passport";

test("generatePassportNumber and formatClientBlindInitials are deterministic and NDA-safe", () => {
  const id1 = generatePassportNumber("user-123", new Date("2027-01-02T00:00:00Z"));
  const id2 = generatePassportNumber("user-123", new Date("2027-01-02T00:00:00Z"));
  const id3 = generatePassportNumber("user-456", new Date("2027-01-02T00:00:00Z"));
  assert.equal(id1, id2);
  assert.notEqual(id1, id3);
  assert.match(id1, /^ACES-AI-2027-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);

  assert.equal(formatClientBlindInitials("Dr. Elena Reyes, MD"), "E. R., MD");
  assert.equal(
    formatClientBlindInitials("Atty. Marco Villanueva, JD"),
    "M. V., JD",
  );
  assert.equal(formatClientBlindInitials("Sofia Tan"), "S. T.");
});

test("buildApplicantPassport enforces earned-titles-only across unverified, medical senior, and VLM instant tracks", () => {
  const unverified = buildApplicantPassport({
    applicantId: "u-new",
    fullName: "Jordan Cruz",
    email: "jordan@example.com",
    phone: "",
    hasPhoto: false,
    emailVerified: false,
    preferredWorkSetting: "Project-Basis",
    timeZone: "Asia/Manila",
    availableHoursPerWeek: 10,
    resumeName: null,
    talentPoolConsentState: "not_opted_in",
    talentPoolOptedIn: false,
    skills: ["medical", "legal"],
    languages: ["English"],
    interestedRoles: ["Medical & Clinical AI Expert — Talent Pool"],
    createdAt: new Date("2027-01-02T00:00:00Z"),
    applicationCount: 0,
    specialistProfile: null,
    passedDomains: [],
    bestScoreByDomain: {},
    proofs: [],
    hasTalentCard: false,
    talentCardVerified: false,
    expertisePaths: [],
    approvedVoiceVerification: false,
    passedLinguistAssessment: false,
    emailVerificationEnabled: false,
  });

  assert.equal(unverified.earnedTitles.length, 0);
  assert.equal(unverified.passportReady, false);
  assert.equal(
    unverified.headlineTitle,
    "Careers Account · Verification Pending",
  );
  assert.equal(unverified.stamps.length, 0);

  const medical = buildApplicantPassport({
    applicantId: "u-med",
    fullName: "Dr. Elena Reyes, MD",
    email: "elena@example.com",
    phone: "+639170000000",
    hasPhoto: true,
    emailVerified: true,
    preferredWorkSetting: "Project-Basis",
    timeZone: "Asia/Manila",
    availableHoursPerWeek: 20,
    resumeName: "elena-cv.pdf",
    talentPoolConsentState: "opted_in",
    talentPoolOptedIn: true,
    skills: ["clinical-review"],
    languages: ["English", "Tagalog"],
    interestedRoles: [],
    createdAt: new Date("2027-01-02T00:00:00Z"),
    applicationCount: 2,
    specialistProfile: {
      primaryDomain: "medical_clinical",
      qualityTier: "senior_adjudicator",
      calibrationScore: 96,
      iaaScore: 93,
      credentialType: "PRC MD",
      credentialVerified: true,
      ndaSigned: true,
      shiftAvailability: "manila_overnight",
      podReady: true,
    },
    passedDomains: ["medical_clinical"],
    bestScoreByDomain: { medical_clinical: 96 },
    proofs: [
      {
        domain: "medical_clinical",
        status: "approved",
        credentialTitle: "Licensed Physician",
        updatedAt: "2027-01-02T00:00:00Z",
      },
    ],
    hasTalentCard: true,
    talentCardVerified: true,
    expertisePaths: ["expert"],
    approvedVoiceVerification: false,
    passedLinguistAssessment: false,
    emailVerificationEnabled: true,
  });

  assert.equal(medical.passportReady, true);
  assert.equal(medical.headlineTitle, "Senior Clinical Adjudicator");
  assert.ok(
    medical.earnedTitles.some((t) => t.id === "medical_verified"),
  );
  assert.ok(
    medical.lockedTitles.some((t) => t.id === "legal_verified"),
  );
  assert.equal(medical.mrz.line1.length, 38);
  assert.equal(medical.mrz.line2.length, 38);
  assert.match(medical.mrzInitials.line1, /^P<ACESE<R<MD</);
  assert.ok(medical.stamps.length >= 2);
  assert.ok(!medical.attestationSummary.includes("12345"));

  const vlm = buildApplicantPassport({
    applicantId: "u-vlm",
    fullName: "Sofia Tan",
    email: "sofia@example.com",
    phone: "",
    hasPhoto: true,
    emailVerified: true,
    preferredWorkSetting: "Part-Time",
    timeZone: "Asia/Singapore",
    availableHoursPerWeek: 15,
    resumeName: null,
    talentPoolConsentState: "not_opted_in",
    talentPoolOptedIn: false,
    skills: ["vlm"],
    languages: ["English"],
    interestedRoles: [],
    createdAt: new Date("2027-01-02T00:00:00Z"),
    applicationCount: 0,
    specialistProfile: null,
    passedDomains: ["vlm_multimodal"],
    bestScoreByDomain: { vlm_multimodal: 92 },
    proofs: [],
    hasTalentCard: false,
    talentCardVerified: false,
    expertisePaths: [],
    approvedVoiceVerification: false,
    passedLinguistAssessment: false,
    emailVerificationEnabled: false,
  });

  assert.equal(vlm.passportReady, true);
  assert.equal(vlm.headlineTitle, "Calibrated Multimodal VLM Expert");
});

test("queryAdminTalentBench and getUnifiedTalentProfile aggregate regular accounts by Passport", async () => {
  const dir = await mkdtemp(join(tmpdir(), "aces-talent-bench-"));
  const url = `file:${join(dir, "bench.db")}`;
  const prevUrl = process.env.TURSO_DATABASE_URL;
  const client = createClient({ url });
  const database = drizzle(client, { schema });

  try {
    await migrate(database, { migrationsFolder: "./drizzle" });
    const now = new Date("2027-01-02T00:00:00Z");

    await database.insert(schema.user).values([
      {
        id: "admin-1",
        name: "Admin Reviewer",
        email: "admin@example.com",
        role: "admin",
        preferredWorkSetting: "Full-Time",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "app-med",
        name: "Dr. Elena Reyes, MD",
        email: "elena@example.com",
        role: "user",
        image: "vault:11111111-1111-4111-8111-111111111111:png",
        emailVerified: true,
        preferredWorkSetting: "Project-Basis",
        timeZone: "Asia/Manila",
        availableHoursPerWeek: 20,
        skillsJson: JSON.stringify(["clinical-review", "ehr"]),
        languagesJson: JSON.stringify(["English", "Tagalog"]),
        resumeName: "elena.pdf",
        resumeUrl: "private-elena-resume",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "app-new",
        name: "Jordan Cruz",
        email: "jordan@example.com",
        role: "user",
        preferredWorkSetting: "Part-Time",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await database.insert(schema.specialistProfiles).values({
      id: "sp-med",
      applicantId: "app-med",
      primaryDomain: "medical_clinical",
      qualityTier: "verified_specialist",
      credentialType: "PRC MD",
      credentialVerified: true,
      ndaSigned: true,
      shiftAvailability: "manila_overnight",
      calibrationScore: 95,
      iaaScore: 92,
      podReady: true,
      updatedAt: now,
    });

    await database.insert(schema.calibrationAttempts).values({
      id: "ca-med",
      applicantId: "app-med",
      domain: "medical_clinical",
      objectiveScore: 95,
      maxScore: 100,
      answersJson: "{}",
      rationaleText: "Thorough clinical reasoning rationale.",
      status: "passed",
      createdAt: now,
    });

    await database.insert(schema.domainExpertProofs).values({
      id: "dp-med",
      applicantId: "app-med",
      domain: "medical_clinical",
      credentialTitle: "PRC Licensed Physician",
      proofSummary: "Redacted license uploaded.",
      supportingUrl: "",
      status: "approved",
      createdAt: now,
      updatedAt: now,
    });

    await database.insert(schema.jobs).values({
      id: "job-1",
      title: "Medical & Clinical AI Expert — Talent Pool",
      department: "Medical & Clinical",
      roleType: "Domain Expert",
      workSetting: "Project-Basis",
      location: "Global (Remote)",
      remote: true,
      summary: "Clinical AI talent pool.",
      description: "Overview",
      requirements: "MD",
      isActive: true,
      createdAt: now,
    });

    await database.insert(schema.applications).values({
      id: "appl-1",
      applicantId: "app-med",
      jobId: "job-1",
      resumeUrl: "private-elena-resume",
      resumeName: "elena.pdf",
      status: "shortlisted",
      submittedAt: now,
    });

    process.env.TURSO_DATABASE_URL = url;
    resetDbForTest();

    const all = await queryAdminTalentBench();
    assert.equal(all.summary.totalAccounts, 2);
    assert.equal(all.summary.passportReadyCount, 1);
    assert.equal(all.summary.podReadyCount, 1);
    assert.equal(
      all.items.some((i) => i.passport.applicantId === "admin-1"),
      false,
    );

    const medPassportId = all.items.find(
      (i) => i.passport.applicantId === "app-med",
    )!.passport.passportNumber;

    const byPassportId = await queryAdminTalentBench({ q: medPassportId });
    assert.equal(byPassportId.items.length, 1);
    assert.equal(byPassportId.items[0].passport.applicantId, "app-med");

    const readyOnly = await queryAdminTalentBench({ status: "passport_ready" });
    assert.equal(readyOnly.items.length, 1);
    assert.equal(readyOnly.items[0].passport.applicantId, "app-med");

    const unified = await getUnifiedTalentProfile("app-med");
    assert.ok(unified);
    assert.equal(unified.passport.passportNumber, medPassportId);
    assert.equal(unified.passport.headlineTitle, "Verified Medical AI Specialist");
    assert.equal(unified.specialistDetail?.podReady, true);
    assert.equal(unified.domainProofs.length, 1);
    assert.equal(unified.applications.length, 1);
    assert.equal(unified.applications[0].jobTitle, "Medical & Clinical AI Expert — Talent Pool");
  } finally {
    process.env.TURSO_DATABASE_URL = prevUrl;
    resetDbForTest();
    client.close();
    await rm(dir, { recursive: true, force: true });
  }
});
