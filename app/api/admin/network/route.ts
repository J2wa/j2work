import { NextRequest } from "next/server";
import { eq, and } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { db } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { commandSchema, type Candidate, type Filters } from "@/lib/network";
import { expired, type Details } from "@/lib/intake";
import { parseInterestedRoles } from "@/lib/role-catalog";
import {
  parseStringListJson,
  CURRENT_PRIVACY_NOTICE_VERSION,
} from "@/lib/consent";
import { sameOrigin, fail, serviceError } from "@/lib/http";
const pool =
  "a.talent_pool_opt_in=1 AND a.talent_pool_consent_status='opted_in' AND a.talent_pool_consent_version=? AND a.talent_pool_consent_decided_at IS NOT NULL";
const eligible = "a.role='user' AND a.banned=0 AND " + pool;
async function search(f: Filters, page: number) {
  const args: (string | number)[] = [];
  const where = ["a.role='user' AND a.banned=0"];
  // Job searches only use information submitted for that application.
  const source = f.job
    ? "applications app JOIN applicants a ON a.id=app.applicant_id"
    : "applicants a";
  const detail = f.job
    ? "json_extract(app.submitted_answers,'$.details')"
    : "c.details";
  const v = (field: string) =>
    "json_extract(" + detail + ",'$.values." + field + "')";
  const languages = f.job ? v("languages") : "a.languages_json";
  const skills = f.job ? v("skills") : "a.skills_json";
  const hours = f.job
    ? "CAST(" + v("hours") + " AS INTEGER)"
    : "a.available_hours_per_week";
  if (f.job) {
    where.push("app.job_id=?");
    args.push(f.job);
  } else {
    where.push(pool);
    args.push(CURRENT_PRIVACY_NOTICE_VERSION);
  }
  function match(value: string, columns: string[]) {
    for (const word of value
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 12)) {
      where.push(
        "instr(lower(" +
          columns.map((x) => "coalesce(" + x + ",'')").join("||' '||") +
          "),lower(?))>0",
      );
      args.push(word);
    }
  }
  match(f.q, [
    "a.full_name",
    "a.email",
    detail,
    ...(f.job ? [] : ["a.interested_roles"]),
  ]);
  match(f.language, [
    languages,
    v("native"),
    v("dialect"),
    v("proficiency"),
    v("pairs"),
  ]);
  match(f.skills, [
    skills,
    v("tools"),
    v("techniques"),
    v("modalities"),
    v("tasks"),
  ]);
  match(f.country, [v("country"), v("city")]);
  match(f.domain, [v("domains"), v("specialty"), v("profession")]);
  match(f.equipment, [v("equipment")]);
  if (f.path) {
    where.push(
      "EXISTS(SELECT 1 FROM json_each(" + detail + ",'$.paths') WHERE value=?)",
    );
    args.push(f.path);
  }
  if (f.minimum) {
    where.push(hours + ">=?");
    args.push(f.minimum);
  }
  if (f.available) {
    where.push(
      hours +
        ">0 AND " +
        (f.job ? "app.submitted_at" : "a.availability_confirmed_at") +
        ">=?",
    );
    args.push(Date.now() - 30 * 86400000);
  }
  if (f.sample) where.push(v("sample") + " IS NOT NULL");
  if (f.verified)
    where.push(
      "c.verified_at IS NOT NULL AND " +
        v("credentials") +
        "=json_extract(c.details,'$.values.credentials')",
    );
  if (f.shortlist) {
    where.push(
      "EXISTS(SELECT 1 FROM recruitment_actions WHERE applicant=a.id AND kind='shortlist' AND item=?)",
    );
    args.push(f.shortlist);
  }
  const from =
    " FROM " +
    source +
    " LEFT JOIN talent_cards c ON c.applicant=a.id WHERE " +
    where.join(" AND ");
  const sql = `SELECT a.id,a.full_name,a.email, ${detail} details, ${hours} hours,
 ${f.job ? "app.id application, '' revision, '[]' interested_roles" : "'' application,c.revision,a.interested_roles"},
 ${languages} languages,${skills} skills,
 c.verified_at IS NOT NULL AND ${v("credentials")}=json_extract(c.details,'$.values.credentials') verified,
 (a.email_verified AND ${pool}) eligible,
 (SELECT json_group_array(item) FROM recruitment_actions WHERE applicant=a.id AND kind='shortlist') lists,
 (SELECT json_group_array(item) FROM recruitment_actions WHERE applicant=a.id AND kind='invite' AND created>coalesce((SELECT max(decided_at) FROM applicant_consent_events WHERE applicant_id=a.id AND decision='withdrawn'),0)) invites,
 (SELECT json_group_array(domain) FROM (SELECT DISTINCT domain FROM calibration_attempts WHERE applicant_id=a.id AND status='passed')) passed
 ${from} ORDER BY a.full_name,a.id LIMIT 40 OFFSET ?`;
  const [count, results] = await db().$client.batch(
    [
      { sql: "SELECT count(*) n" + from, args },
      { sql, args: [CURRENT_PRIVACY_NOTICE_VERSION, ...args, 40 * page] },
    ],
    "read",
  );
  const rows: Candidate[] = results.rows.map((r) => {
    const details: Details = r.details
      ? JSON.parse(String(r.details))
      : { paths: [], values: {} };
    if (!f.job)
      Object.assign(details.values, {
        languages: parseStringListJson(String(r.languages)).join(", "),
        skills: parseStringListJson(String(r.skills)).join(", "),
      });
    return {
      id: String(r.id),
      name: String(r.full_name),
      email: String(r.email),
      details,
      hours: r.hours === null || r.hours === "" ? null : Number(r.hours),
      verified: !!r.verified,
      revision: String(r.revision || ""),
      lists: JSON.parse(String(r.lists)),
      assessments: JSON.parse(String(r.passed)),
      invites: JSON.parse(String(r.invites)),
      application: String(r.application),
      eligible: !!r.eligible,
      roles: parseInterestedRoles(String(r.interested_roles)),
    };
  });
  return Response.json(
    { rows, total: Number(count.rows[0].n) },
    { headers: { "Cache-Control": "private,no-store" } },
  );
}
export async function POST(req: NextRequest) {
  try {
    if (!sameOrigin(req)) return fail("Invalid origin.", 403);
    const access = await adminAccess();
    if (access.error) return access.error;
    const owner = access.user.id,
      client = db().$client;
    const parsed = commandSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail("Check your selections and fields.");
    const x = parsed.data;
    if (x.op === "search") return await search(x.filters, x.page);
    if (x.op === "template") {
      const r = await client.execute({
        sql: "INSERT INTO intake_templates(name,form,owner) VALUES(?,?,?) ON CONFLICT DO NOTHING",
        args: [x.name, JSON.stringify(x.form), owner],
      });
      if (!r.rowsAffected) return fail("Use a different template name.", 409);
    } else if (x.op === "save") {
      await client.execute({
        sql: "INSERT INTO recruitment_searches(owner,name,filters) VALUES(?,?,?) ON CONFLICT(owner,name) DO UPDATE SET filters=excluded.filters",
        args: [owner, x.name, JSON.stringify(x.filters)],
      });
    } else if (x.op === "verify") {
      const r = await client.execute({
        sql: `UPDATE talent_cards SET verified_at=?,verified_by=? WHERE applicant=? AND revision=? AND json_extract(details,'$.values.credentials') IS NOT NULL AND applicant IN (SELECT a.id FROM applicants a WHERE ${eligible})`,
        args: [
          x.verified ? Date.now() : null,
          x.verified ? owner : null,
          x.id,
          x.revision,
          CURRENT_PRIVACY_NOTICE_VERSION,
        ],
      });
      if (!r.rowsAffected)
        return fail("Refresh the profile before reviewing credentials.", 409);
    } else {
      if (x.op === "invite") {
        const job = await db().query.jobs.findFirst({
          where: and(eq(jobs.id, x.item), eq(jobs.isActive, true)),
        });
        if (!job || (job.intakeForm && expired(job.intakeForm)))
          return fail("Choose an open project.");
      }
      const entries = Array.from(new Set(x.ids));
      const results = await client.batch(
        entries.map((id) =>
          x.op === "shortlist" && x.remove
            ? {
                sql: "DELETE FROM recruitment_actions WHERE applicant=? AND kind='shortlist' AND item=?",
                args: [id, x.item],
              }
            : {
                sql: `INSERT INTO recruitment_actions(applicant,kind,item,owner,created) SELECT a.id,?,?,?,? FROM applicants a WHERE a.id=? AND ${eligible}
 ${x.op === "shortlist" ? "" : "AND a.email_verified=1"} ${x.op === "invite" ? "AND NOT EXISTS(SELECT 1 FROM applications WHERE applicant_id=a.id AND job_id=?)" : ""}
 ON CONFLICT(applicant,kind,item) DO UPDATE SET created=excluded.created,owner=excluded.owner`,
                args: [
                  x.op,
                  x.item,
                  owner,
                  Date.now(),
                  id,
                  CURRENT_PRIVACY_NOTICE_VERSION,
                  ...(x.op === "invite" ? [x.item] : []),
                ],
              },
        ),
        "write",
      );
      return Response.json({
        count: results.reduce((n, r) => n + r.rowsAffected, 0),
      });
    }
    return Response.json({ ok: true });
  } catch (e) {
    return serviceError(e);
  }
}
