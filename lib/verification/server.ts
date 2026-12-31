import { randomUUID, randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import type { Row, InValue, Transaction, Client } from "@libsql/client";
import { db } from "../db";
import { isAdminRole } from "../admin";
import { draw } from "../linguists/tasks";
import {
  specSchema,
  formSchema,
  builtins,
  blank,
  checks,
  requested,
  rating,
  slots,
  section,
  idTypes,
  residenceTypes,
  type Case,
  type Spec,
  type Form,
  type Decisions,
  type Section,
  type Evidence,
} from "./model";
import { seal, unseal } from "./storage";

export const day = 86400000;
export class Problem extends Error {
  constructor(
    message: string,
    public code = 400,
  ) {
    super(message);
  }
}
export function must(
  ok: unknown,
  message = "Unavailable or already updated. Refresh and try again.",
  code = 409,
): asserts ok {
  if (!ok) throw new Problem(message, code);
}
type Conn = Transaction | Client;
export async function rows(q: Conn, sql: string, ...args: InValue[]) {
  return (await q.execute({ sql, args })).rows;
}
export async function event(
  q: Conn,
  subject: string,
  actor: string,
  action: string,
) {
  await rows(
    q,
    "INSERT INTO verification_events(subject,actor,action,created) VALUES (?,?,?,?)",
    subject,
    actor,
    action,
    Date.now(),
  );
}
export async function write<T>(fn: (q: Transaction) => Promise<T>) {
  const q = await db().$client.transaction("write");
  try {
    const r = await fn(q);
    await q.commit();
    return r;
  } finally {
    q.close();
  }
}
export async function actor(q: Conn, id: string) {
  const [u] = await rows(
    q,
    `SELECT a.role,a.email,a.full_name,a.email_verified,a.resume_url,r.granted FROM applicants a LEFT JOIN verification_reviewers r ON a.id=r.reviewer WHERE a.id=? AND coalesce(a.banned,0)=0`,
    id,
  );
  must(u, "Account unavailable.", 403);
  const admin = isAdminRole(String(u.role));
  const manager =
    admin &&
    (u.role === "super_admin" ||
      String(u.email).toLowerCase() ===
        (process.env.CAREERS_ADMIN_EMAIL?.trim().toLowerCase() ||
          "careers@acesintelligence.xyz"));
  return {
    id,
    admin,
    manager,
    documents: admin && (manager || !!u.granted),
    name: String(u.full_name),
    verified: !!u.email_verified,
    resume: String(u.resume_url || ""),
  };
}
export type Actor = Awaited<ReturnType<typeof actor>>;
export function permit(ok: unknown): asserts ok {
  must(ok, "Permission denied.", 403);
}
export const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export const pack = (id: string, data: unknown) =>
  seal("form:" + id, Buffer.from(JSON.stringify(data))).toString("base64");
export function unpack(r: Row): Form {
  return r.form
    ? formSchema.parse(
        JSON.parse(
          unseal(
            "form:" + r.id,
            Buffer.from(String(r.form), "base64"),
          ).toString(),
        ),
      )
    : blank(JSON.parse(String(r.spec)));
}
export const specOf = (r: Row): Spec => JSON.parse(String(r.spec));
export async function items(q: Conn, id: string): Promise<Evidence[]> {
  return (
    await rows(
      q,
      "SELECT id,slot,mime,seconds FROM verification_files WHERE subject=? AND status='ready' AND expires>?",
      id,
      Date.now(),
    )
  ).map((r) => ({
    id: String(r.id),
    slot: String(r.slot),
    mime: String(r.mime),
    seconds: Number(r.seconds),
  }));
}
const query = `SELECT v.*,a.full_name,a.email_verified,a.resume_url,a.banned,EXISTS(SELECT 1 FROM linguist_cards l WHERE l.owner=v.owner AND l.language=json_extract(v.spec,'$.language')) as profile FROM verification_cases v JOIN applicants a ON a.id=v.owner`;
export async function lookup(q: Conn, id: string) {
  const [r] = await rows(q, query + " WHERE v.id=?", id);
  must(r && !r.banned, "Record unavailable.", 404);
  return r;
}
export function brief(r: Row): Case {
  const d: Decisions = JSON.parse(String(r.decisions));
  return {
    id: String(r.id),
    template: String(r.template),
    spec: specOf(r),
    name: String(r.full_name),
    state: String(r.state),
    decisions: d,
    attempt: Number(r.attempt),
    expires: Number(r.expires),
    sharing: !!r.sharing,
    created: Number(r.created),
    submitted: Number(r.submitted),
    completed: Number(r.completed),
    hasResume: !!r.resume_url,
    hasProfile: !!r.profile,
    sections:
      Number(r.expires) > Date.now() ? JSON.parse(String(r.sections)) : [],
    emailVerified: !!r.email_verified,
    files: [],
  };
}
export async function templates(q: Conn, all = false) {
  const stored = await rows(
    q,
    all
      ? "SELECT * FROM verification_templates ORDER BY created DESC"
      : `SELECT t.id,t.enabled,CASE WHEN t.enabled=1 AND (json_extract(t.spec,'$.job')='' OR j.is_active=1) THEN t.spec END AS spec FROM verification_templates t LEFT JOIN jobs j ON j.id=json_extract(t.spec,'$.job') ORDER BY t.created DESC`,
  );
  const custom = new Set(stored.map((r) => r.id));
  return [
    ...stored
      .filter((r) => r.spec)
      .map((r) => ({
        id: String(r.id),
        spec: specOf(r),
        enabled: !!r.enabled,
      })),
    ...builtins.filter((t) => !custom.has(t.id) && (all || t.enabled)),
  ];
}
export async function dashboard(id: string, admin = false) {
  const q = db().$client,
    u = await actor(q, id);
  if (admin) permit(u.admin);
  const list = await rows(
    q,
    query.replace(
      "v.*",
      "v.id,v.spec,v.template,v.attempt,v.state,v.created,v.completed,v.expires,v.submitted,v.decisions,v.sections,v.sharing",
    ) +
      (admin
        ? " WHERE v.state NOT IN ('Draft','Withdrawn') AND v.owner<>? AND coalesce(a.banned,0)=0"
        : " WHERE v.owner=?") +
      " ORDER BY v.created DESC",
    id,
  );
  const cases = list.map((r) => {
    const c = brief(r);
    if (admin) {
      for (const key of checks) {
        const item = c.decisions[key];
        if (item) item.notes = "";
      }
    }
    return c;
  });
  const jobs = admin
    ? (
        await rows(
          q,
          "SELECT id,title,is_active FROM jobs ORDER BY is_active DESC,title",
        )
      ).map((r) => ({
        id: String(r.id),
        title: String(r.title),
        active: !!r.is_active,
      }))
    : [];
  const reviewers =
    admin && u.manager
      ? (
          await rows(
            q,
            `SELECT a.id,a.full_name,r.granted FROM applicants a LEFT JOIN verification_reviewers r ON a.id=r.reviewer WHERE a.role IN ('admin','super_admin') AND coalesce(a.banned,0)=0 AND a.id<>?`,
            id,
          )
        ).map((r) => ({
          id: String(r.id),
          name: String(r.full_name),
          granted: !!r.granted,
        }))
      : [];
  return {
    admin,
    cases,
    jobs,
    reviewers,
    templates: await templates(q, admin),
    documents: u.documents,
    manager: u.manager,
    emailVerified: u.verified,
    resume: !!u.resume,
  };
}
export type Dashboard = Awaited<ReturnType<typeof dashboard>>;
export function checkSection(u: Actor, r: Row, key: Section) {
  permit(u.admin && u.id !== r.owner);
  if (key === "Identity" || key === "Residence") permit(u.documents);
  must(
    r.state !== "Draft" &&
      r.state !== "Withdrawn" &&
      Number(r.expires) > Date.now(),
    "Unavailable or expired.",
    410,
  );
}
function scoped(f: Form, key: Section, s: Spec) {
  const data = blank(s);
  if (key === "Speech")
    return {
      ...f,
      education: [],
      Identity: data.Identity,
      Residence: data.Residence,
      birth: "",
    };
  if (key === "Education")
    return { ...data, education: f.education, school: f.school };
  if (key === "Identity") return { ...data, Identity: f.Identity };
  return {
    ...data,
    Residence: f.Residence,
    current: f.current,
    birth: f.birth,
    early: f.early,
    child: f.child,
    teen: f.teen,
  };
}
export function validate(s: Spec, f: Form, files: Evidence[]) {
  const has = (slot: string) => files.find((v) => v.slot === slot);
  must(
    ["Yes", "No", "Prefer not to say"].includes(f.first) && f.home && f.current,
    "Complete the language and current residence fields.",
  );
  if (s.history)
    must(
      f.early && f.child,
      "Provide childhood regions or an alternative explanation.",
    );
  must(
    s.recording === "Either" || s.recording === f.mode,
    "Select the configured recording mode.",
  );
  for (const slot of slots(s, f))
    must(has(slot), "Record every requested part.");
  if (f.mode === "Continuous") {
    const duration = has("combined")!.seconds;
    const cuts = [0, ...f.cuts, duration];
    must(
      cuts.length === s.count + 1 + Number(s.intro) &&
        cuts.slice(1).every((v, i) => v - cuts[i] >= 0.5),
      "Mark the end of each part in order.",
    );
    if (s.intro)
      must(
        cuts[1] >= 45 && cuts[1] <= Math.min(s.seconds, 90),
        "Your introduction must be 45–90 seconds.",
      );
  }
  if (s.intro && f.mode === "Separate")
    must(
      has("intro")!.seconds >= 45,
      "Please record at least 45 seconds for your introduction.",
    );
  for (const k of requested(s, f)) {
    if (k === "Education")
      must(
        f.education.length &&
          f.education.every(
            (v) =>
              v.institution && v.level && v.country && v.years && v.language,
          ),
        "Complete the education records.",
      );
    if (k === "Residence" || k === "Identity") {
      const p = f[k];
      must(
        (k === "Identity" ? idTypes : residenceTypes).includes(p.kind) &&
          p.country &&
          has(k) &&
          (!p.back || has(k + "Back")),
        "Complete the " + k.toLowerCase() + " evidence.",
      );
      must(
        !p.expiry || p.expiry >= new Date().toISOString().slice(0, 10),
        "Choose a current document.",
      );
    }
  }
}
const uid = z.string().uuid();
const key = z.enum(checks);
const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("template"),
    id: z.string().max(80).optional(),
    spec: specSchema,
    draft: z.boolean().optional(),
  }),
  z.strictObject({
    action: z.literal("toggle"),
    id: z.string().max(80),
    enabled: z.boolean(),
  }),
  z.strictObject({
    action: z.literal("grant"),
    reviewer: z.string().max(128),
    grant: z.boolean(),
  }),
  z.strictObject({
    action: z.literal("start"),
    template: z.string().max(80),
    consent: z.literal(true),
  }),
  z.strictObject({ action: z.literal("open"), id: uid, key: key.optional() }),
  z.strictObject({
    action: z.literal("save"),
    id: uid,
    form: formSchema,
    submit: z.boolean(),
    sharing: z.boolean(),
  }),
  z.strictObject({
    action: z.literal("review"),
    id: uid,
    key,
    outcome: z.enum(["Approved", "Retake", "Review"]),
    notes: z.string().trim().min(4).max(500),
    marks: z.array(z.number().int().min(0).max(100)).max(6),
    intro: z.boolean(),
    read: z.boolean(),
    native: z.boolean(),
    regional: z.boolean(),
  }),
  z.strictObject({ action: z.literal("withdraw"), id: uid }),
  z.strictObject({ action: z.literal("revoke"), id: uid }),
  z.strictObject({ action: z.literal("share"), id: uid }),
  z.strictObject({ action: z.literal("audit"), id: uid }),
]);
export async function perform(id: string, input: unknown) {
  const b = command.parse(input);
  return write(async (q) => {
    const u = await actor(q, id),
      now = Date.now();
    if (b.action === "grant") {
      permit(u.manager && id !== b.reviewer);
      const reviewer = await actor(q, b.reviewer);
      permit(reviewer.admin);
      if (b.grant)
        await rows(
          q,
          "INSERT OR REPLACE INTO verification_reviewers VALUES(?,?,?)",
          b.reviewer,
          id,
          now,
        );
      else
        await rows(
          q,
          "DELETE FROM verification_reviewers WHERE reviewer=?",
          b.reviewer,
        );
      await event(
        q,
        b.reviewer,
        id,
        b.grant ? "Granted document review" : "Removed document review",
      );
      return {};
    }
    if (b.action === "template" || b.action === "toggle") {
      permit(u.admin);
      const old = (await templates(q, true)).find((t) => t.id === b.id);
      if (b.id) must(old);
      const spec = b.action === "toggle" ? old!.spec : b.spec;
      const enabled = b.action === "toggle" ? b.enabled : !b.draft;
      if (spec.job) {
        const [job] = await rows(
          q,
          "SELECT is_active FROM jobs WHERE id=?",
          spec.job,
        );
        must(job, "Job unavailable.");
        must(
          !enabled || job.is_active,
          "Activate the job before publishing this assessment.",
        );
      }
      const tid = b.id || randomUUID();
      await rows(
        q,
        "INSERT OR REPLACE INTO verification_templates VALUES(?,?,?,?,?)",
        tid,
        JSON.stringify(spec),
        +enabled,
        id,
        now,
      );
      await event(
        q,
        tid,
        id,
        b.action === "template"
          ? enabled
            ? "Published template"
            : "Saved private template"
          : "Changed availability",
      );
      return {};
    }
    if (b.action === "start") {
      const t = (await templates(q)).find((t) => t.id === b.template);
      must(t);
      const existing = await rows(
        q,
        "SELECT state,attempt FROM verification_cases WHERE owner=? AND template=? ORDER BY attempt DESC",
        id,
        t.id,
      );
      must(
        !existing.length ||
          ["Retake", "Withdrawn", "Expired"].includes(
            String(existing[0].state),
          ),
        "A case is already open or approved.",
      );
      const n = existing.filter(
        (r) => r.state !== "Withdrawn" && r.state !== "Expired",
      ).length;
      const [counts] = await rows(
        q,
        "SELECT count(*) n FROM verification_cases WHERE owner=? AND template=? AND submitted IS NOT NULL",
        id,
        t.id,
      );
      must(
        Number(counts.n) < t.spec.attempts && n < t.spec.attempts,
        "Attempt limit reached. Contact recruitment.",
      );
      const s = {
        ...t.spec,
        prompts: t.spec.random
          ? draw(t.spec.prompts, t.spec.count)
          : t.spec.prompts.slice(0, t.spec.count),
      };
      const caseId = randomUUID();
      await rows(
        q,
        `INSERT INTO verification_cases(id,owner,template,spec,attempt,state,created,expires) VALUES(?,?,?,?,?,'Draft',?,?)`,
        caseId,
        id,
        t.id,
        JSON.stringify(s),
        existing.length + 1,
        now,
        now + 14 * day,
      );
      await event(
        q,
        caseId,
        id,
        "Accepted internal review and retention notice v1",
      );
      return { id: caseId };
    }
    const r = await lookup(q, b.id),
      c = brief(r),
      s = c.spec,
      own = r.owner === id;
    if (b.action === "audit") {
      permit(u.manager || own);
      return {
        events: (
          await rows(
            q,
            "SELECT action,actor,created FROM verification_events WHERE subject=? ORDER BY id DESC LIMIT 100",
            c.id,
          )
        ).map((e) => ({
          ...e,
          actor: own
            ? e.actor === id
              ? "You"
              : "ACES or authorized recipient"
            : e.actor,
        })),
      };
    }
    if (b.action === "withdraw" || b.action === "revoke") {
      permit(own || (b.action === "revoke" && u.admin));
      await rows(q, "DELETE FROM verification_links WHERE subject=?", c.id);
      await rows(
        q,
        "UPDATE verification_cases SET sharing=0,resume_ref=NULL WHERE id=?",
        c.id,
      );
      if (b.action === "withdraw") {
        await rows(
          q,
          "UPDATE verification_cases SET state='Withdrawn',decisions='{}',form=NULL,expires=? WHERE id=?",
          now,
          c.id,
        );
        await rows(
          q,
          "UPDATE verification_files SET expires=? WHERE subject=?",
          now,
          c.id,
        );
      }
      await event(
        q,
        c.id,
        id,
        b.action === "withdraw"
          ? "Withdrew verification and sharing"
          : "Revoked sharing",
      );
      return {};
    }
    must(
      c.state !== "Withdrawn" && c.expires > now,
      "Evidence has expired.",
      410,
    );
    if (b.action === "share") {
      permit(
        u.admin && !own && c.state === "Approved" && c.sharing && !!s.client,
      );
      const token = randomBytes(32).toString("hex");
      await rows(
        q,
        "INSERT INTO verification_links VALUES(?,?,?,?)",
        hash(token),
        c.id,
        id,
        Math.min(c.expires, now + day),
      );
      await event(q, c.id, id, "Created private review link");
      return { token };
    }
    if (b.action === "save") {
      permit(own && c.state === "Draft");
      const f = b.form;
      for (const k of ["Identity", "Residence"] as const)
        if (s[k] === "Off") f[k] = blank(s)[k];
      if (s.Education === "Off") f.education = [];
      if (!s.history) f.birth = f.early = f.child = f.teen = "";
      if (b.submit) {
        const uploaded = await items(q, c.id);
        validate(s, f, uploaded);
        const keep = new Set(slots(s, f));
        for (const key of requested(s, f)) {
          if (key === "Education")
            f.education.forEach((_, i) => keep.add("school" + i));
          if (key === "Identity" || key === "Residence") {
            keep.add(key);
            if (f[key].back) keep.add(key + "Back");
          }
        }
        for (const file of uploaded)
          if (!keep.has(file.slot))
            await rows(
              q,
              "UPDATE verification_files SET status='replaced',expires=? WHERE id=?",
              now,
              file.id,
            );
        must(!b.sharing || s.client, "A named client is required for sharing.");
        const expiry = now + 60 * day;
        await rows(
          q,
          "UPDATE verification_cases SET state='Submitted',submitted=?,sharing=?,resume_ref=?,expires=? WHERE id=?",
          now,
          +b.sharing,
          b.sharing ? u.resume : null,
          expiry,
          c.id,
        );
        await rows(
          q,
          "UPDATE verification_files SET expires=? WHERE subject=? AND status='ready'",
          expiry,
          c.id,
        );
        await event(
          q,
          c.id,
          id,
          b.sharing
            ? "Submitted with client sharing consent v1"
            : "Submitted for internal review only",
        );
      }
      await rows(
        q,
        "UPDATE verification_cases SET form=?,sections=? WHERE id=?",
        pack(c.id, f),
        JSON.stringify(requested(s, f)),
        c.id,
      );
      return {};
    }
    if (b.key) checkSection(u, r, b.key);
    else permit(own);
    const f = unpack(r);
    if (b.action === "open") {
      if (b.key) {
        permit(requested(s, f).includes(b.key));
        await event(q, c.id, id, "Viewed " + b.key + " review");
      }
      const files = (await items(q, c.id)).filter(
        (v) => !b.key || section(v.slot) === b.key,
      );
      return {
        ...c,
        form: b.key ? scoped(f, b.key, s) : f,
        files,
        decisions: b.key ? { [b.key]: c.decisions[b.key] } : c.decisions,
      };
    }
    const required = requested(s, f);
    must(
      required.includes(b.key) &&
        c.state === "Submitted" &&
        (!c.decisions[b.key] || c.decisions[b.key]?.outcome === "Review"),
    );
    const previous = (
      await rows(
        q,
        "SELECT actor FROM verification_events WHERE subject=? AND action=? ORDER BY id DESC LIMIT 1",
        c.id,
        "Second review · " + b.key,
      )
    )[0];
    must(
      previous?.actor !== id,
      "An independent reviewer must decide this case.",
    );
    let score: number | undefined;
    if (b.key === "Speech") {
      must(b.marks.length === (s.intro ? 6 : 5), "Complete each rating.");
      score = rating(b.marks, s.intro);
      if (b.outcome === "Approved")
        must(
          score >= 90 && b.read && (!s.intro || b.intro),
          "Approval requires 90%, the requested readings and introduction.",
        );
      if (score >= 80 && score < 90 && !previous)
        must(
          b.outcome === "Review",
          "Scores of 80–89 need an independent review.",
        );
      if (score < 80) must(b.outcome !== "Approved");
    }
    c.decisions[b.key] = {
      outcome: b.outcome,
      notes: b.notes,
      marks: b.key === "Speech" ? b.marks : [],
      score,
      date: now,
      intro: b.intro && s.intro,
      read: b.read,
      native: b.native && f.first === "Yes",
      regional: b.regional && !!s.variety,
    };
    const state =
      b.outcome === "Retake"
        ? "Retake"
        : required.every((k) => c.decisions[k]?.outcome === "Approved")
          ? "Approved"
          : "Submitted";
    const expires = state === "Submitted" ? c.expires : now + 30 * day;
    await rows(
      q,
      "UPDATE verification_cases SET decisions=?,state=?,completed=?,expires=? WHERE id=?",
      JSON.stringify(c.decisions),
      state,
      state === "Submitted" ? null : now,
      expires,
      c.id,
    );
    if (state !== "Submitted")
      await rows(
        q,
        "UPDATE verification_files SET expires=? WHERE subject=? AND status='ready'",
        expires,
        c.id,
      );
    await event(
      q,
      c.id,
      id,
      (b.outcome === "Review" ? "Second review" : b.outcome) + " · " + b.key,
    );
    return { state };
  });
}
