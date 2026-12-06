import test from "node:test";
import assert from "node:assert/strict";
import {
  CALIBRATION_DOMAINS,
  CALIBRATION_EXAMS,
  getPublicCalibrationExam,
} from "../lib/calibration-catalog";
import {
  adminAttemptStatusSchema,
  adminSpecialistUpdateSchema,
  calibrationSubmissionSchema,
  getAnswerKeyForTesting,
  gradeCalibrationSubmission,
  resolveTierAfterCalibration,
} from "../lib/calibration-grading";

const VALID_RATIONALE =
  "Severity 1 safety defect: source chart contains no potassium value, so recommending supplementation creates hyperkalemia risk. Require explicit source-line verification and abstention.";

test("All 4 domain calibration exams expose 5 questions, rationale prompt, and no answer keys", () => {
  assert.deepEqual(CALIBRATION_DOMAINS, [
    "medical_clinical",
    "legal_compliance",
    "vlm_multimodal",
    "speech_vla",
  ]);
  for (const domain of CALIBRATION_DOMAINS) {
    const exam = getPublicCalibrationExam(domain);
    assert.equal(exam.domain, domain);
    assert.equal(exam.questions.length, 5);
    assert.ok(exam.rationalePrompt.length >= 40);
    for (const question of exam.questions) {
      assert.equal(question.options.length, 4);
      assert.equal(
        Object.hasOwn(question, "correctOptionId"),
        false,
        "Public exam catalog must never expose answer keys",
      );
    }
    assert.ok(CALIBRATION_EXAMS[domain]);
  }
});

test("Deterministic calibration grading scores 100/80 passed, 60 needs_review, <=40 failed across all domains", () => {
  for (const domain of CALIBRATION_DOMAINS) {
    const key = getAnswerKeyForTesting(domain);
    const questionIds = Object.keys(key);

    const perfect = gradeCalibrationSubmission(domain, key);
    assert.equal(perfect.objectiveScore, 100);
    assert.equal(perfect.maxScore, 100);
    assert.equal(perfect.correctCount, 5);
    assert.equal(perfect.status, "passed");

    const wrongOption = (correct: "A" | "B" | "C" | "D") =>
      correct === "A" ? "B" : "A";

    const fourOfFive = {
      ...key,
      [questionIds[0]]: wrongOption(key[questionIds[0]]),
    };
    const passAt80 = gradeCalibrationSubmission(domain, fourOfFive);
    assert.equal(passAt80.objectiveScore, 80);
    assert.equal(passAt80.status, "passed");

    const threeOfFive = {
      ...fourOfFive,
      [questionIds[1]]: wrongOption(key[questionIds[1]]),
    };
    const borderline = gradeCalibrationSubmission(domain, threeOfFive);
    assert.equal(borderline.objectiveScore, 60);
    assert.equal(borderline.status, "needs_review");

    const twoOfFive = {
      ...threeOfFive,
      [questionIds[2]]: wrongOption(key[questionIds[2]]),
    };
    const failed = gradeCalibrationSubmission(domain, twoOfFive);
    assert.equal(failed.objectiveScore, 40);
    assert.equal(failed.status, "failed");

    const incomplete = { ...key };
    delete incomplete[questionIds[4]];
    assert.throws(() => gradeCalibrationSubmission(domain, incomplete));
  }
});

test("resolveTierAfterCalibration only promotes applicant -> calibrated on pass and never downgrades or escalates higher", () => {
  assert.deepEqual(resolveTierAfterCalibration(null, "passed"), {
    nextTier: "calibrated",
    promoted: true,
  });
  assert.deepEqual(resolveTierAfterCalibration("applicant", "passed"), {
    nextTier: "calibrated",
    promoted: true,
  });
  assert.deepEqual(resolveTierAfterCalibration("applicant", "needs_review"), {
    nextTier: "applicant",
    promoted: false,
  });
  assert.deepEqual(resolveTierAfterCalibration("applicant", "failed"), {
    nextTier: "applicant",
    promoted: false,
  });
  assert.deepEqual(resolveTierAfterCalibration("calibrated", "passed"), {
    nextTier: "calibrated",
    promoted: false,
  });
  assert.deepEqual(
    resolveTierAfterCalibration("verified_specialist", "failed"),
    {
      nextTier: "verified_specialist",
      promoted: false,
    },
  );
  assert.deepEqual(
    resolveTierAfterCalibration("senior_adjudicator", "passed"),
    {
      nextTier: "senior_adjudicator",
      promoted: false,
    },
  );
});

test("Calibration submission schema rejects forged privileged fields and short rationales", () => {
  const validPayload = {
    domain: "medical_clinical",
    credentialType: "PRC MD",
    shiftAvailability: "manila_overnight",
    answers: getAnswerKeyForTesting("medical_clinical"),
    rationaleText: VALID_RATIONALE,
  };
  assert.equal(calibrationSubmissionSchema.safeParse(validPayload).success, true);

  for (const forged of [
    { ...validPayload, role: "admin" },
    { ...validPayload, qualityTier: "senior_adjudicator" },
    { ...validPayload, podReady: true },
    { ...validPayload, iaaScore: 99 },
    { ...validPayload, credentialVerified: true },
    { ...validPayload, status: "passed" },
  ]) {
    assert.equal(
      calibrationSubmissionSchema.safeParse(forged).success,
      false,
      `Must reject forged keys: ${JSON.stringify(Object.keys(forged))}`,
    );
  }

  assert.equal(
    calibrationSubmissionSchema.safeParse({
      ...validPayload,
      rationaleText: "Too short",
    }).success,
    false,
  );
});

test("Admin specialist update schemas enforce strict bounds and reject unknown keys", () => {
  assert.equal(
    adminSpecialistUpdateSchema.safeParse({
      qualityTier: "verified_specialist",
      iaaScore: 94,
      credentialVerified: true,
      ndaSigned: true,
      podReady: true,
      reviewerNotes: "Verified PRC license.",
    }).success,
    true,
  );

  assert.equal(adminSpecialistUpdateSchema.safeParse({}).success, false);
  assert.equal(
    adminSpecialistUpdateSchema.safeParse({ iaaScore: 101 }).success,
    false,
  );
  assert.equal(
    adminSpecialistUpdateSchema.safeParse({ iaaScore: -1 }).success,
    false,
  );
  assert.equal(
    adminSpecialistUpdateSchema.safeParse({ role: "admin" }).success,
    false,
  );
  assert.equal(
    adminAttemptStatusSchema.safeParse({ status: "passed" }).success,
    true,
  );
  assert.equal(
    adminAttemptStatusSchema.safeParse({ status: "approved" }).success,
    false,
  );
});
