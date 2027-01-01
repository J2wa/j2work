import test from "node:test";
import assert from "node:assert/strict";
import {
  BADGE_TIERS,
  DOMAIN_BADGES,
  SKILL_BADGES,
  computeProfileReadiness,
  getBadgeDefinition,
  mapCalibrationDomainToBadgeId,
  qualityTierToBadgeTier,
  resolveApplicantBadges,
} from "../lib/verification-badges";

test("Badge catalog exposes 10 skills and 12 domains with unique IDs and codes", () => {
  assert.equal(SKILL_BADGES.length, 10);
  assert.equal(DOMAIN_BADGES.length, 12);

  const all = [...SKILL_BADGES, ...DOMAIN_BADGES];
  assert.equal(new Set(all.map((b) => b.id)).size, 22);
  assert.equal(new Set(all.map((b) => b.code)).size, 22);
  assert.equal(new Set(all.map((b) => `${b.kind}:${b.id}`)).size, 22);

  assert.equal(DOMAIN_BADGES.filter((d) => d.live).length, 4);
  assert.equal(mapCalibrationDomainToBadgeId("medical_clinical"), "medical");
  assert.equal(mapCalibrationDomainToBadgeId("legal_compliance"), "legal");
  assert.equal(mapCalibrationDomainToBadgeId("vlm_multimodal"), "vlm");
  assert.equal(mapCalibrationDomainToBadgeId("speech_vla"), "speech_vla");

  assert.equal(qualityTierToBadgeTier(null), "locked");
  assert.equal(qualityTierToBadgeTier("applicant"), "locked");
  assert.equal(qualityTierToBadgeTier("calibrated"), "calibrated");
  assert.equal(
    qualityTierToBadgeTier("verified_specialist"),
    "verified_specialist",
  );
  assert.equal(
    qualityTierToBadgeTier("senior_adjudicator"),
    "senior_adjudicator",
  );

  assert.equal(getBadgeDefinition("domain", "medical").code, "MED-2026");
  assert.equal(getBadgeDefinition("skill", "qa").code, "SKL-QA");
  assert.ok(BADGE_TIERS.senior_adjudicator.rank > BADGE_TIERS.verified_specialist.rank);
});

test("resolveApplicantBadges keeps self-declared skills locked for unverified applicant", () => {
  const result = resolveApplicantBadges({
    specialistProfile: null,
    passedCalibrationDomains: [],
    skills: ["RLHF", "Red Teaming", "Tagalog"],
    languages: ["English", "Tagalog"],
    interestedRoles: ["AI Model Evaluator"],
    expertisePaths: ["ai"],
    talentCardVerified: false,
    approvedVoiceVerification: false,
    passedLinguistAssessment: false,
  });

  assert.equal(result.earned.length, 0);
  assert.equal(result.available.length, 22);
  assert.equal(result.primaryBadge.earned, false);
  assert.equal(result.primaryBadge.id, "medical");

  const redteam = result.all.find((b) => b.id === "redteam");
  assert.equal(redteam?.earned, false);
  assert.equal(redteam?.declared, true);

  const sea = result.all.find((b) => b.id === "sea");
  assert.equal(sea?.earned, false);
  assert.equal(sea?.fullReload, true);
  assert.equal(sea?.actionHref, "/careers/languages");

  const mos = result.all.find((b) => b.id === "mos");
  assert.equal(mos?.earned, false);
  assert.equal(mos?.fullReload, true);
  assert.equal(mos?.actionHref, "/careers/verification");
});

test("resolveApplicantBadges unlocks medical domain and calibrated skills when exam passed", () => {
  const result = resolveApplicantBadges({
    specialistProfile: {
      primaryDomain: "medical_clinical",
      qualityTier: "calibrated",
      calibrationScore: 88,
      iaaScore: null,
      credentialVerified: false,
      ndaSigned: false,
      podReady: false,
    },
    passedCalibrationDomains: ["medical_clinical"],
    skills: ["Clinical Review"],
    languages: ["English"],
    interestedRoles: [],
    expertisePaths: [],
    talentCardVerified: false,
    approvedVoiceVerification: false,
    passedLinguistAssessment: false,
  });

  const med = result.all.find((b) => b.id === "medical");
  assert.equal(med?.earned, true);
  assert.equal(med?.tier, "calibrated");
  assert.equal(result.primaryBadge.id, "medical");
  assert.equal(result.primaryBadge.tier, "calibrated");

  const rlhf = result.all.find((b) => b.id === "rlhf");
  const ann = result.all.find((b) => b.id === "annotation");
  const qa = result.all.find((b) => b.id === "qa");
  assert.equal(rlhf?.earned, true);
  assert.equal(ann?.earned, true);
  assert.equal(qa?.earned, false);
});

test("resolveApplicantBadges unlocks voice, SEA, and QA badges for verified_specialist", () => {
  const result = resolveApplicantBadges({
    specialistProfile: {
      primaryDomain: "speech_vla",
      qualityTier: "verified_specialist",
      calibrationScore: 94,
      iaaScore: 96,
      credentialVerified: true,
      ndaSigned: true,
      podReady: true,
    },
    passedCalibrationDomains: ["speech_vla", "vlm_multimodal"],
    skills: ["Speech QA"],
    languages: ["English", "Taglish"],
    interestedRoles: [],
    expertisePaths: ["voice"],
    talentCardVerified: true,
    approvedVoiceVerification: true,
    passedLinguistAssessment: true,
  });

  const speech = result.all.find((b) => b.id === "speech_vla");
  const vlm = result.all.find((b) => b.id === "vlm");
  const mos = result.all.find((b) => b.id === "mos");
  const trn = result.all.find((b) => b.id === "transcription");
  const sea = result.all.find((b) => b.id === "sea");
  const vision = result.all.find((b) => b.id === "vision");
  const qa = result.all.find((b) => b.id === "qa");

  assert.equal(speech?.tier, "verified_specialist");
  assert.equal(vlm?.tier, "calibrated");
  assert.equal(mos?.tier, "verified_specialist");
  assert.equal(trn?.tier, "verified_specialist");
  assert.equal(sea?.tier, "verified_specialist");
  assert.equal(vision?.tier, "calibrated");
  assert.equal(qa?.tier, "verified_specialist");
  assert.equal(result.primaryBadge.id, "speech_vla");
});

test("resolveApplicantBadges elevates primary and QA badges to senior_adjudicator", () => {
  const result = resolveApplicantBadges({
    specialistProfile: {
      primaryDomain: "legal_compliance",
      qualityTier: "senior_adjudicator",
      calibrationScore: 98,
      iaaScore: 95,
      credentialVerified: true,
      ndaSigned: true,
      podReady: true,
    },
    passedCalibrationDomains: ["legal_compliance"],
    skills: ["Legal QA"],
    languages: ["English"],
    interestedRoles: [],
    expertisePaths: [],
    talentCardVerified: true,
    approvedVoiceVerification: false,
    passedLinguistAssessment: false,
  });

  assert.equal(result.primaryBadge.id, "legal");
  assert.equal(result.primaryBadge.tier, "senior_adjudicator");
  assert.equal(
    result.all.find((b) => b.id === "qa")?.tier,
    "senior_adjudicator",
  );
});

test("computeProfileReadiness reflects emailVerificationEnabled flag and progress", () => {
  const withEmailDisabled = computeProfileReadiness({
    name: "Maria Reyes",
    timeZone: "Asia/Manila",
    availableHoursPerWeek: 30,
    hasProfilePhoto: true,
    emailVerificationEnabled: false,
    emailVerified: false,
    resumeName: "maria.pdf",
    skills: ["RLHF"],
    languages: ["English"],
    hasTalentCard: true,
    passedCalibrationCount: 1,
    qualityTier: "calibrated",
    talentPoolOptedIn: true,
  });
  assert.equal(withEmailDisabled.totalCount, 7);
  assert.equal(withEmailDisabled.completedCount, 7);
  assert.equal(withEmailDisabled.percent, 100);
  assert.equal(withEmailDisabled.nextStep, null);

  const withEmailEnabled = computeProfileReadiness({
    name: "Maria Reyes",
    timeZone: "Asia/Manila",
    availableHoursPerWeek: 30,
    hasProfilePhoto: false,
    emailVerificationEnabled: true,
    emailVerified: false,
    resumeName: null,
    skills: [],
    languages: ["English"],
    hasTalentCard: false,
    passedCalibrationCount: 0,
    qualityTier: "applicant",
    talentPoolOptedIn: false,
  });
  assert.equal(withEmailEnabled.totalCount, 8);
  assert.equal(withEmailEnabled.completedCount, 1);
  assert.equal(withEmailEnabled.percent, 13);
  assert.equal(withEmailEnabled.nextStep?.id, "profile_photo");
});
