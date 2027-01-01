import assert from "node:assert/strict";
import test from "node:test";
import { buildApplicationMilestones } from "../lib/application-milestones";

const SUBMITTED_AT = "2026-12-01T08:00:00.000Z";
const UPDATED_AT = "2026-12-05T09:30:00.000Z";

test("submitted keeps review current and future steps upcoming with no fabricated dates", () => {
  const steps = buildApplicationMilestones({
    status: "submitted",
    submittedAtIso: SUBMITTED_AT,
    onboarding: null,
    timeline: [{ label: "Application submitted", dateIso: SUBMITTED_AT }],
  });
  assert.equal(steps.length, 5);
  assert.equal(steps[0].state, "completed");
  assert.equal(steps[0].dateIso, SUBMITTED_AT);
  assert.equal(steps[1].state, "current");
  assert.equal(steps[1].detail, "In queue");
  assert.equal(steps[1].dateIso, null);
  assert.equal(steps[2].state, "upcoming");
  assert.equal(steps[3].state, "upcoming");
  assert.equal(steps[4].state, "upcoming");
});

test("reviewing marks review step as under review", () => {
  const steps = buildApplicationMilestones({
    status: "reviewing",
    submittedAtIso: SUBMITTED_AT,
    timeline: [{ label: "Status moved to reviewing", dateIso: UPDATED_AT }],
  });
  assert.equal(steps[1].state, "current");
  assert.equal(steps[1].detail, "Under review");
  assert.equal(steps[1].dateIso, UPDATED_AT);
  assert.equal(steps[2].state, "upcoming");
});

test("shortlisted without onboarding never implies an active Workzone link", () => {
  const steps = buildApplicationMilestones({
    status: "shortlisted",
    submittedAtIso: SUBMITTED_AT,
    onboarding: null,
    timeline: [{ label: "Shortlisted", dateIso: UPDATED_AT }],
  });
  assert.equal(steps[1].state, "completed");
  assert.equal(steps[2].state, "current");
  assert.equal(steps[2].detail, "Selection review — no link yet");
  assert.equal(steps[3].state, "upcoming");
  assert.equal(steps[3].detail, "If selected");
  assert.equal(steps[3].dateIso, null);
  assert.equal(steps[4].state, "upcoming");
});

test("hired without onboarding shows preparing invite", () => {
  const steps = buildApplicationMilestones({
    status: "hired",
    submittedAtIso: SUBMITTED_AT,
    onboarding: null,
  });
  assert.equal(steps[2].state, "completed");
  assert.equal(steps[3].state, "upcoming");
  assert.equal(steps[3].detail, "Preparing invite");
  assert.equal(steps[4].state, "upcoming");
});

test("onboarding_invited and contract_pending activate step 4 as current", () => {
  const invited = buildApplicationMilestones({
    status: "shortlisted",
    submittedAtIso: SUBMITTED_AT,
    onboarding: { status: "onboarding_invited", updatedAt: UPDATED_AT },
  });
  assert.equal(invited[2].state, "completed");
  assert.equal(invited[3].state, "current");
  assert.equal(invited[3].detail, "Action needed");
  assert.equal(invited[3].dateIso, UPDATED_AT);

  const contract = buildApplicationMilestones({
    status: "shortlisted",
    submittedAtIso: SUBMITTED_AT,
    onboarding: { status: "contract_pending", updatedAt: UPDATED_AT },
  });
  assert.equal(contract[3].state, "current");
  assert.equal(contract[3].detail, "Agreement pending");
});

test("ready_for_activation and active_assigned advance step 5 cleanly", () => {
  const ready = buildApplicationMilestones({
    status: "hired",
    submittedAtIso: SUBMITTED_AT,
    onboarding: { status: "ready_for_activation", updatedAt: UPDATED_AT },
  });
  assert.equal(ready[3].state, "completed");
  assert.equal(ready[4].state, "current");
  assert.equal(ready[4].detail, "Final activation");

  const active = buildApplicationMilestones({
    status: "hired",
    submittedAtIso: SUBMITTED_AT,
    onboarding: {
      status: "active_assigned",
      targetProjectName: "MED-2026 Pod A",
      updatedAt: UPDATED_AT,
    },
  });
  assert.equal(active[4].state, "completed");
  assert.equal(active[4].detail, "MED-2026 Pod A");
  assert.equal(active[4].dateIso, UPDATED_AT);
});

test("expired onboarding marks step 4 as issue and not_selected stops rail cleanly", () => {
  const expired = buildApplicationMilestones({
    status: "shortlisted",
    submittedAtIso: SUBMITTED_AT,
    onboarding: { status: "expired", updatedAt: UPDATED_AT },
  });
  assert.equal(expired[3].state, "issue");
  assert.equal(expired[3].detail, "Needs help");
  assert.equal(expired[3].dateIso, UPDATED_AT);

  const closed = buildApplicationMilestones({
    status: "not_selected",
    submittedAtIso: SUBMITTED_AT,
  });
  assert.equal(closed[1].state, "completed");
  assert.equal(closed[2].state, "stopped");
  assert.equal(closed[3].state, "stopped");
  assert.equal(closed[4].state, "upcoming");
});
