import { contactInputs, runContacts } from "./contact-invitations";
import { z } from "zod";
import { directoryInputs, runDirectory } from "./talent-directory";
import { db } from "./db";
import { callOwner, check } from "./p5-local";
import type { InValue } from "@libsql/client";
export const actorId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const word = z.string().trim().min(1).max(80);
const list = z.array(word).min(1).max(30);
const hours = z.number().finite().min(0).max(10000);
const state = z.enum(["pending", "passed", "failed"]);
const zone = word.refine((v) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: v });
    return true;
  } catch {
    return false;
  }
});
export const input = z.discriminatedUnion("op", [
  ...directoryInputs,
  ...contactInputs,
  z.strictObject({
    op: z.literal("confirm"),
    skills: list,
    languages: list,
    zone,
    hours,
  }),
  z.strictObject({ op: z.literal("withdraw") }),
  z.strictObject({ op: z.literal("mine") }),
  z.strictObject({
    op: z.literal("link"),
    code: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  z.strictObject({
    op: z.literal("sign"),
    offerId: z.uuid(),
    digest: z.string().length(64),
    signature: z.string().trim().min(2).max(150),
    agree: z.literal(true),
  }),
  z.strictObject({ op: z.literal("decline"), offerId: z.uuid() }),
  z.strictObject({
    op: z.literal("bench"),
    skill: word.optional(),
    language: word.optional(),
    zone: zone.optional(),
    vetting: state.optional(),
    hours: hours.optional(),
    since: z.number().int().nonnegative().optional(),
  }),
  z.strictObject({ op: z.literal("vet"), applicant: actorId, vetting: state }),
  z.strictObject({
    op: z.literal("queue"),
    applicant: actorId,
    hours: hours.positive(),
  }),
  z.strictObject({ op: z.literal("dispatch"), id: z.uuid() }),
]);
export const query = async (sql: string, ...args: InValue[]) =>
  (await db().$client.execute({ sql, args })).rows;
export async function recruiter(actor: string) {
  return !!(
    await query(
      `SELECT 1 FROM applicants a JOIN p5_recruiters r ON r.actor=a.id
 WHERE a.id=? AND a.role IN ('admin','super_admin') AND a.banned=0 AND a.email_verified=1`,
      actor,
    )
  )[0];
}
const current = `SELECT p.*, a.full_name AS applicant_name, a.email AS applicant_email,
  (SELECT x.id FROM applications x WHERE x.applicant_id=a.id AND (x.intake_source='portal' OR x.status='shortlisted') ORDER BY CASE WHEN x.intake_source='portal' THEN 0 ELSE 1 END, x.submitted_at DESC, x.id DESC LIMIT 1) AS shortlisted_application_id
 FROM p5_profiles p JOIN applicants a ON a.id=p.applicant
 JOIN talent_source ts ON ts.id=a.id
 WHERE ts.reason='ready' AND p.ambiguous=0 AND p.confirmed>=ts.confirmed
 AND p.confirmed>=? AND p.hours>0`;
const cutoff = () => Date.now() - 30 * 86400000;
export async function snapshot(actor: string) {
  const authorized = await query(
    "SELECT 1 FROM applicants a LEFT JOIN p5_profiles p ON p.applicant=a.id WHERE a.id=? AND a.email_verified=1 AND a.banned=0 AND coalesce(p.ambiguous,0)=0",
    actor,
  );
  check(authorized[0]);
  const profile = (await query(current + " AND a.id=?", cutoff(), actor))[0];
  return {
    personId: actor,
    available: Number(profile?.hours ?? 0),
    passed:
      profile?.vetting === "passed" &&
      (await recruiter(String(profile.examiner))),
  };
}
async function commitments(actor: string, applicant: string) {
  const r = z
    .strictObject({ hours })
    .parse(await callOwner({ op: "commitments", actor, applicant }));
  return r.hours;
}
export async function run(actor: string, b: z.infer<typeof input>) {
  switch (b.op) {
    case "confirm": {
      const nowMs = Date.now();
      await db().$client.batch(
        [
          {
            sql: `UPDATE applicants SET
              talent_pool_opt_in=1,
              talent_pool_consent_status='opted_in',
              talent_pool_consent_version='2026-12-careers-v1',
              talent_pool_consent_decided_at=?,
              talent_pool_withdrawn_at=NULL,
              skills_json=?,
              languages_json=?,
              time_zone=?,
              available_hours_per_week=?,
              availability_confirmed_at=?,
              eligibility_sequence=eligibility_sequence+1
              WHERE id=?`,
            args: [
              nowMs,
              JSON.stringify(b.skills),
              JSON.stringify(b.languages),
              b.zone,
              Math.round(b.hours),
              nowMs,
              actor,
            ],
          },
          {
            sql: `INSERT INTO p5_profiles(applicant,skills,languages,zone,hours,confirmed,ref) VALUES(?,?,?,?,?,?,?)
 ON CONFLICT(applicant) DO UPDATE SET skills=excluded.skills,languages=excluded.languages,zone=excluded.zone,
 hours=excluded.hours,confirmed=excluded.confirmed`,
            args: [
              actor,
              JSON.stringify(b.skills),
              JSON.stringify(b.languages),
              b.zone,
              b.hours,
              nowMs,
              crypto.randomUUID(),
            ],
          },
        ],
        "write",
      );
      return { confirmed: true };
    }
    case "withdraw": {
      const nowMs = Date.now();
      const seqRow = (
        await query(
          "SELECT eligibility_sequence seq FROM applicants WHERE id=?",
          actor,
        )
      )[0];
      const nextSeq = Number(seqRow?.seq ?? 1) + 1;
      await db().$client.batch(
        [
          {
            sql: `UPDATE applicants SET
              talent_pool_opt_in=0,
              talent_pool_consent_status='withdrawn',
              talent_pool_withdrawn_at=?,
              eligibility_sequence=?
              WHERE id=?`,
            args: [nowMs, nextSeq, actor],
          },
          {
            sql: `UPDATE talent_pool_outreach_queue SET
              status='cancelled',
              cancelled_at=?,
              cancel_reason='consent_withdrawn'
              WHERE applicant_id=? AND status='queued'`,
            args: [nowMs, actor],
          },
          {
            sql: `INSERT INTO careers_outbox_events
              (id,schema_version,source,type,applicant_id,record_ids_json,sequence,occurred_at,payload_json)
              VALUES(?,'1.0','aces-careers','careers.talent_pool.consent_withdrawn',?,?,?,?,?)`,
            args: [
              `evt_${crypto.randomUUID()}`,
              actor,
              JSON.stringify({ applicantId: actor }),
              nextSeq,
              nowMs,
              JSON.stringify({
                applicantId: actor,
                consentStatus: "withdrawn",
                eligibleForMatching: false,
                outreachSuppressed: true,
              }),
            ],
          },
        ],
        "write",
      );
      return { withdrawn: true };
    }
    case "mine":
    case "link":
    case "sign":
    case "decline":
      await snapshot(actor);
      return callOwner({ ...b, actor });
  }
  check(await recruiter(actor));
  if (b.op === "contactList" || b.op === "contactPreview" || b.op === "contactSend") {
    return runContacts(actor, b);
  }
  if (b.op === "directory" || b.op === "previewInvites" || b.op === "sendInvites") {
    return runDirectory(actor, b);
  }
  if (b.op === "vet") {
    check(actor !== b.applicant);
    check(
      (
        await query(
          "UPDATE p5_profiles SET vetting=?,examiner=? WHERE applicant=? AND ambiguous=0 RETURNING applicant",
          b.vetting,
          actor,
          b.applicant,
        )
      )[0],
    );
    return { saved: true };
  }
  if (b.op === "bench") {
    const matches = [];
    for (const row of await query(
      current + " AND p.confirmed>=? ORDER BY p.confirmed DESC",
      cutoff(),
      b.since ?? 0,
    )) {
      const skills = list.parse(JSON.parse(String(row.skills))),
        languages = list.parse(JSON.parse(String(row.languages)));
      if (
        (b.skill && !skills.includes(b.skill)) ||
        (b.language && !languages.includes(b.language)) ||
        (b.zone && b.zone !== row.zone) ||
        (b.vetting && b.vetting !== row.vetting)
      )
        continue;
      const available =
        Number(row.hours) - (await commitments(actor, String(row.applicant)));
      if (available > 0 && available >= (b.hours ?? 0))
        matches.push({
          id: row.applicant,
          name: String(row.applicant_name || ""),
          email: String(row.applicant_email || ""),
          shortlistedApplicationId:
            typeof row.shortlisted_application_id === "string"
              ? row.shortlisted_application_id
              : null,
          skills,
          languages,
          zone: row.zone,
          available,
          confirmed: row.confirmed,
          vetting: row.vetting,
        });
    }
    return { matches };
  }
  const row =
    b.op === "queue"
      ? b
      : (
          await query(
            "SELECT * FROM p5_outreach WHERE id=? AND recruiter=?",
            b.id,
            actor,
          )
        )[0];
  check(row);
  if ("state" in row && row.state !== "queued") return { state: row.state };
  const applicant = String(row.applicant);
  const committed = Number(row.hours);
  const reserved = await commitments(actor, applicant);
  // Re-read both permissions and the current confirmation in the write, including after an owner round trip.
  const valid = `EXISTS(SELECT 1 FROM (${current}) q WHERE applicant=? AND vetting='passed' AND hours>=?
 AND EXISTS(SELECT 1 FROM applicants a JOIN p5_recruiters r ON a.id=r.actor WHERE a.id=q.examiner AND a.banned=0 AND a.email_verified=1 AND a.role IN ('admin','super_admin'))) AND EXISTS(SELECT 1 FROM p5_recruiters r JOIN applicants a ON a.id=r.actor WHERE r.actor=? AND a.banned=0 AND a.email_verified=1 AND a.role IN ('admin','super_admin'))`;
  const args = [cutoff(), applicant, committed + reserved, actor];
  if (b.op === "queue") {
    const id = crypto.randomUUID();
    check(
      (
        await query(
          `INSERT INTO p5_outreach SELECT ?,?,?,?,'queued',? WHERE ${valid} RETURNING id`,
          id,
          applicant,
          actor,
          b.hours,
          Date.now(),
          ...args,
        )
      )[0],
    );
    return { id, state: "queued" };
  }
  // The local outreach sink only records simulated delivery.
  return (
    (
      await query(
        `UPDATE p5_outreach SET state=CASE WHEN ${valid} THEN 'simulated' ELSE 'suppressed' END WHERE id=? AND state='queued' RETURNING state`,
        ...args,
        b.id,
      )
    )[0] ?? { state: "unchanged" }
  );
}

// No authorization uses this projection. Consent is effective in Careers even if delivery fails.
export async function publishProfile(applicant: string) {
  const profile = (
    await query("SELECT ref,seq FROM p5_profiles WHERE applicant=?", applicant)
  )[0];
  if (!profile) return;
  await query(
    "INSERT OR IGNORE INTO p5_events(id,ref,sequence,time) VALUES(?,?,?,?)",
    crypto.randomUUID(),
    profile.ref,
    profile.seq,
    new Date().toISOString(),
  );
  for (const row of await query(
    "SELECT * FROM p5_events WHERE ref=? AND sent=0 ORDER BY sequence DESC",
    profile.ref,
  )) {
    const event = {
      version: 1,
      id: row.id,
      source: "careers",
      type: "availability.changed",
      recordIds: [row.ref],
      sequence: row.sequence,
      time: row.time,
    };
    await callOwner({ op: "availability", ref: row.ref, event });
    await query("UPDATE p5_events SET sent=1 WHERE id=?", row.id);
  }
}
