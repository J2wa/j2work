import { badges } from "../verification/model";
import { db } from "../db";
import { parseStringListJson } from "../consent";
import {
  type Attempt,
  type Card,
  type Exam,
  type Offer,
  type Entry,
  type QueueItem,
  languageName,
} from "./model";
import type { RecruitmentApplicantItem } from "../unified-recruitment";
import { sql } from "drizzle-orm";

export const summary =
  "a.id,a.track,a.label,a.state,a.created,a.submitted,a.decided,a.feedback,a.score,a.version";
export async function offers(admin = false): Promise<Offer[]> {
  const { rows } = await db().$client.execute(
    "SELECT id,active,spec FROM linguist_exams " +
      (admin ? "" : "WHERE active=1") +
      " ORDER BY created DESC",
  );
  return rows.map((r) => {
    const spec: Exam = JSON.parse(String(r.spec));
    return {
      id: String(r.id),
      active: !!r.active,
      title: spec.title,
      language: spec.language,
      variety: spec.variety,
      job: spec.job,
      role: spec.role,
      required: spec.required,
      skills: spec.skills,
      guidelines: spec.guidelines,
      count: spec.cases.length,
    };
  });
}
export async function mine(id: string) {
  const [user, cards, attempts] = await db().$client.batch(
    [
      {
        sql: "SELECT languages_json,t.details FROM applicants u LEFT JOIN talent_cards t ON t.applicant=u.id WHERE u.id=? AND coalesce(u.banned,0)=0",
        args: [id],
      },
      {
        sql: "SELECT id,details,revision FROM linguist_cards WHERE owner=? ORDER BY updated DESC",
        args: [id],
      },
      {
        sql: `SELECT a.card,${summary} FROM linguist_attempts a JOIN linguist_cards c ON c.id=a.card WHERE c.owner=? AND a.state!='Superseded' ORDER BY a.created DESC`,
        args: [id],
      },
    ],
    "read",
  );
  const u = user.rows[0];
  if (!u) return { legacy: [], cards: [] };
  let native = "";
  try {
    native = JSON.parse(String(u.details))?.values?.native || "";
  } catch {}
  const legacy = Array.from(
    new Set(
      [
        ...parseStringListJson(u.languages_json),
        ...String(native).split(/[,;\n]/),
      ]
        .map(languageName)
        .filter(Boolean),
    ),
  );
  return {
    legacy,
    cards: cards.rows.map(
      (r) =>
        ({
          ...JSON.parse(String(r.details)),
          id: r.id,
          revision: r.revision,
          attempts: attempts.rows.filter((a) => a.card === r.id),
        }) as Card,
    ),
  };
}
export async function directory(actor: string) {
  const [people, passed, queue, jobs] = await db().$client.batch(
    [
      `SELECT c.id,c.owner,c.revision,c.details,u.full_name,t.zone,t.hours,t.confirmed,t.reason,s.iaa_score
 FROM linguist_cards c JOIN talent_source t ON t.id=c.owner JOIN applicants u ON u.id=c.owner
 LEFT JOIN specialist_profiles s ON s.applicant_id=c.owner LEFT JOIN p5_profiles p ON p.applicant=c.owner
 WHERE t.reason IN ('ready','verify','confirm','expired','hours','details') AND coalesce(p.ambiguous,0)=0
 ORDER BY c.updated DESC`,
      `SELECT a.card,a.track,a.label,a.decided,a.state,a.id FROM linguist_attempts a WHERE a.state='Passed'`,
      {
        sql: `SELECT a.id,a.label,a.state,a.submitted,c.language,c.variety,a.assigned=? AS mine,
 (a.assigned IS NOT NULL AND a.assigned<>? AND a.claimed>?) AS busy FROM linguist_attempts a
 JOIN linguist_cards c ON c.id=a.card JOIN applicants u ON c.owner=u.id
 WHERE c.owner<>? AND coalesce(u.banned,0)=0 AND a.state IN ('Submitted','Second review','Adjudication','Appealed')
 AND NOT EXISTS(SELECT 1 FROM linguist_reviews r WHERE r.attempt=a.id AND r.reviewer=?) ORDER BY a.submitted`,
        args: [actor, actor, Date.now() - 3600000, actor, actor],
      },
      "SELECT id,title FROM jobs WHERE is_active=1 ORDER BY title",
    ],
    "read",
  );
  const byCard = new Map<string, Attempt[]>();
  for (const r of passed.rows) {
    const k = String(r.card);
    if (!byCard.has(k)) byCard.set(k, []);
    byCard.get(k)!.push(r as unknown as Attempt);
  }
  const entries: Entry[] = people.rows.map((r) => {
    const p = JSON.parse(String(r.details));
    return {
      owner: String(r.owner),
      name: String(r.full_name),
      zone: String(r.zone || ""),
      hours: Number(r.hours),
      confirmed: Number(r.confirmed),
      quality: r.iaa_score == null ? null : Number(r.iaa_score),
      ready: r.reason === "ready",
      card: {
        ...p,
        id: r.id,
        revision: r.revision,
        context: "",
        credentials: "",
        experience: "",
        background:
          p.background === "First language" ? "First language" : "Other",
        attempts: byCard.get(String(r.id)) || [],
      },
    };
  });
  return {
    entries,
    queue: queue.rows.map(
      (r) =>
        ({
          id: String(r.id),
          label: String(r.label),
          language: String(r.language),
          variety: String(r.variety),
          state: String(r.state),
          submitted: Number(r.submitted),
          mine: !!r.mine,
          busy: !!r.busy,
        }) satisfies QueueItem,
    ),
    jobs: jobs.rows.map((r) => ({ id: String(r.id), title: String(r.title) })),
  };
}
export const requirement = (
  id: string,
  owner: string,
) => sql`SELECT e.language,json_extract(e.spec,'$.title') AS title FROM linguist_exams e
 WHERE e.active=1 AND e.required=1 AND e.job=${id} AND NOT EXISTS (
 SELECT 1 FROM linguist_attempts a JOIN linguist_cards c ON c.id=a.card WHERE c.owner=${owner} AND a.state='Passed' AND a.track=e.id) LIMIT 1`;

// The signed Workzone feed only receives qualifications tied to the selected application.
export async function withQualifications<T extends RecruitmentApplicantItem>(
  items: T[],
) {
  const eligible = items.filter(
    (i) =>
      i.applicationId &&
      !i.banned &&
      !i.ambiguousIdentity &&
      i.onboardingConsent === "current" &&
      ["shortlisted", "hired"].includes(i.applicationStatus || "") &&
      !["withdrawn", "cancelled", "expired", "failed"].includes(
        i.onboarding?.status || "",
      ),
  );
  if (!eligible.length) return items;
  const { rows } = await db().$client.execute({
    sql: `SELECT x.id,c.owner,c.language,c.variety,a.decided,json_extract(e.spec,'$.title') project,
 json_extract(e.spec,'$.role') role,json_extract(e.spec,'$.skills') skills
 FROM applications x JOIN linguist_cards c ON c.owner=x.applicant_id
 JOIN linguist_attempts a ON a.card=c.id AND a.state='Passed'
 JOIN linguist_exams e ON e.id=a.track AND e.job=x.job_id
 WHERE x.id IN (${eligible.map(() => "?").join(",")}) AND x.status IN ('shortlisted','hired')`,
    args: eligible.map((i) => i.applicationId),
  });
  const verified = await db().$client.execute({
    sql: `SELECT x.id,v.owner,v.spec,v.decisions,v.completed FROM applications x
    JOIN verification_cases v ON v.owner=x.applicant_id AND json_extract(v.spec,'$.job')=x.job_id
    WHERE x.id IN (${eligible.map(() => "?").join(",")}) AND x.status IN ('shortlisted','hired') AND v.state='Approved'`,
    args: eligible.map((i) => i.applicationId),
  });
  return items.map((i) => {
    const found = rows.filter(
      (r) => r.id === i.applicationId && r.owner === i.applicantId,
    );
    const checks = verified.rows
      .filter((v) => v.id === i.applicationId && v.owner === i.applicantId)
      .map((v) => {
        const t = JSON.parse(String(v.spec));
        return {
          language: t.language,
          variety: t.variety,
          role: "Verification complete",
          project: t.title,
          skills: badges(JSON.parse(String(v.decisions))),
          date: new Date(Number(v.completed)).toISOString().slice(0, 10),
        };
      });
    return !found.length && !checks.length
      ? i
      : {
          ...i,
          languageQualifications: [
            ...checks,
            ...found.map((r) => ({
              language: r.language,
              variety: r.variety,
              role: r.role,
              project: r.project,
              skills: JSON.parse(String(r.skills)),
              date: new Date(Number(r.decided)).toISOString().slice(0, 10),
            })),
          ],
        };
  });
}
