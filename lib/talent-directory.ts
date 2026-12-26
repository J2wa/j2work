import { createHash } from "node:crypto";
import { Resend } from "resend";
import { z } from "zod";
import { db } from "./db";
import { applicantEmailConfiguration } from "./email";
import { isMockMailDeliveryOnly } from "./p3-flags";
import { noticeTitle, noticeBody } from "./talent-notice";
import { check } from "./p5-local";

const day = 86400000;
const cooldown = 7 * day;
const maxBatch = 20;
const personId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const selection = z.array(personId).min(1).max(maxBatch);
export const directoryInputs = [
  z.strictObject({
    op: z.literal("directory"),
    pending: z.boolean(),
    search: z.string().trim().max(120),
    page: z.number().int().min(0).max(100000),
  }),
  z.strictObject({ op: z.literal("previewInvites"), ids: selection }),
  z.strictObject({
    op: z.literal("sendInvites"), ids: selection, batch: z.uuid(),
    preview: z.string().length(64), confirmed: z.literal(true),
  }),
] as const;

type Command = z.infer<(typeof directoryInputs)[number]>;
type Row = Record<string, unknown>;
const permission = `EXISTS(SELECT 1 FROM p5_recruiters r JOIN applicants u ON u.id=r.actor
 WHERE r.actor=? AND u.banned=0 AND u.email_verified=1 AND u.role IN ('admin','super_admin'))`;
const pending = "reason NOT IN ('ready','blocked','withdrawn','review')";
const inviteable = `d.reason IN ('renew','verify','confirm','expired','hours','details')
 AND d.role='user' AND (d.last_invite IS NULL OR d.last_invite<=?)
 AND NOT EXISTS(SELECT 1 FROM applicants alt WHERE alt.id<>d.id AND lower(trim(alt.email))=lower(trim(d.email)))`;
const email = (row: Row) => String(row.email).trim().toLowerCase();
const canSend = (row: Row) => Number(row.allowed)===1 && z.email().safeParse(email(row)).success;
const channel = (r: Row) => r.reason==="renew" ? "portal" : "email";
const subject = "Confirm your availability for the ACES Talent Pool";
const body = [
  "Hello,",
  "You opted into the ACES Intelligence talent pool. To be considered for upcoming projects, please confirm your current availability.",
  "Sign in to ACES Careers. If your email is unverified, verify it in My profile first. Then open Talent pool, review your skills, languages, time zone and weekly hours, and select Confirm availability.",
  "https://careers.acesintelligence.xyz/talent",
  "Participation is optional. Your existing applications are unaffected. You can withdraw or update your preferences at https://careers.acesintelligence.xyz/careers/profile.",
  "ACES Intelligence Recruitment",
].join("\n\n");

async function directory(cmd: Extract<Command,{op:"directory"}>) {
  const search = cmd.search.toLowerCase();
  const filter = `(?='' OR instr(lower(full_name),?) OR instr(lower(email),?) OR instr(lower(coalesce(latest_job,'')),?))`;
  const args = [search,search,search,search];
  const [counts,rows] = await db().$client.batch([
    { sql: `SELECT (SELECT count(*) FROM bench_contacts) AS contacts, count(*) total, count(*) FILTER(WHERE ${pending}) pending,
              count(*) FILTER(WHERE reason='ready') ready
            FROM talent_directory WHERE ${filter}`, args },
    { sql: `SELECT d.*, (${inviteable}) allowed,
              (SELECT x.id FROM applications x WHERE x.applicant_id=d.id AND (x.intake_source='portal' OR x.status='shortlisted')
               ORDER BY CASE WHEN x.intake_source='portal' THEN 0 ELSE 1 END, x.submitted_at DESC, x.id DESC LIMIT 1) AS shortlisted_application_id
          FROM talent_directory d
          WHERE ${filter} ${cmd.pending ? "AND "+pending : ""}
          ORDER BY created_at DESC,id LIMIT 20 OFFSET ?`,
      args:[Date.now()-cooldown,...args,cmd.page*20] },
  ],"read");
  const count = counts.rows[0];
  return {
    contacts:Number(count.contacts), total:Number(count.total), pending:Number(count.pending), ready:Number(count.ready),
    rows: rows.rows.map(r=>({
      id:String(r.id), name:String(r.full_name), email:String(r.email),
      applications:Number(r.application_count), job:String(r.latest_job || ""),
      reason:String(r.reason), canInvite:canSend(r),
      recent:Number(r.last_invite || 0)>Date.now()-cooldown,
      shortlistedApplicationId: typeof r.shortlisted_application_id === "string" ? r.shortlisted_application_id : null,
    })),
  };
}

type Delivery = (to:string, id:string)=>Promise<"sent"|"failed"|"uncertain">;
function liveDelivery(): Delivery | undefined {
  const config = applicantEmailConfiguration();
  if (!config || isMockMailDeliveryOnly() || process.env.VERCEL_ENV!=="production") return;
  const resend = new Resend(process.env.RESEND_API_KEY);
  return async (to,id)=>{
    const result = await resend.emails.send(
      {from:config.from,to,subject,text:body},
      {idempotencyKey:"talent-availability/"+id},
    );
    return result.data?.id ? "sent" : result.error ? "failed" : "uncertain";
  };
}

// Invoked only after the workforce route has validated the signed-in recruiter.
export async function runDirectory(actor:string, cmd:Command, delivery=liveDelivery) {
  const client=db().$client;
  if (cmd.op==="directory") return directory(cmd);
  const ids=[...new Set(cmd.ids)].sort();
  const candidates=(await client.execute({
    sql:`SELECT d.id,d.full_name,d.email,d.reason,(${inviteable}) allowed
         FROM talent_directory d WHERE d.id IN (${ids.map(()=>"?").join(",")}) ORDER BY d.id`,
    args:[Date.now()-cooldown,...ids],
  })).rows;
  const eligible=candidates.filter(canSend);
  // Only the reviewed subset may proceed. An address change requires a new preview.
  const reviewed = cmd.op==="previewInvites" ? eligible : candidates;
  const preview=createHash("sha256").update(JSON.stringify([actor,
    reviewed.map(r=>[r.id,email(r),channel(r)]),subject,body,noticeTitle,noticeBody])).digest("hex");
  const send=delivery();
  if(cmd.op==="previewInvites") return {
    recipients:eligible.map(r=>({id:r.id,name:r.full_name,email:email(r),channel:channel(r)})),
    skipped:ids.length-eligible.length,preview,subject,body,enabled:!!send || eligible.every(r=>channel(r)==="portal"),
  };
  check(ids.length===candidates.length && preview===cmd.preview,409);
  check(!!send || eligible.every(r=>channel(r)==="portal"),409);
  const result={posted:0,sent:0,skipped:ids.length-eligible.length,failed:0,uncertain:0};
  for(const row of eligible){
    const id=String(row.id);
    const now=Date.now();
    const method=channel(row);
    // The claim and both permission checks share a single SQLite write.
    const claim=await client.execute({
      sql:`INSERT INTO talent_invitations(batch,applicant,recruiter,created,state,channel)
        SELECT ?,d.id,?,?,?,? FROM talent_directory d
        WHERE d.id=? AND d.reason=? AND lower(trim(d.email))=? AND ${inviteable} AND ${permission}
        ON CONFLICT(batch,applicant) DO NOTHING`,
      args:[cmd.batch,actor,now,method==="portal"?"sent":"sending",method,id,String(row.reason),email(row),now-cooldown,actor],
    });
    if(!claim.rowsAffected){ result.skipped++;continue; }
    if(method==="portal"){ result.posted++;continue; }
    if(!send) throw new Error("Delivery unavailable");
    let state:Awaited<ReturnType<Delivery>>;
    try {state=await send(email(row),cmd.batch+"/"+id);}
    catch {state="uncertain";}
    result[state]++;
    await client.execute({
      sql:"UPDATE talent_invitations SET state=? WHERE batch=? AND applicant=? AND recruiter=?",
      args:[state,cmd.batch,id,actor],
    });
    if(eligible.length>1) await new Promise(resolve=>setTimeout(resolve,550));
  }
  return result;
}
