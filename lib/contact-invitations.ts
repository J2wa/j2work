import { createHash, randomUUID } from "node:crypto";
import { Resend } from "resend";
import { z } from "zod";
import { db } from "./db";
import { check } from "./p5-local";
import { applicantEmailConfiguration } from "./email";
import { isMockMailDeliveryOnly } from "./p3-flags";

const selection = z.array(z.string().trim().toLowerCase().max(254).email()).min(1).max(100);
export const contactInputs = [
  z.strictObject({op:z.literal("contactList")}),
  z.strictObject({op:z.literal("contactPreview"), emails:selection}),
  z.strictObject({
    op:z.literal("contactSend"), emails:selection, batch:z.uuid(), expires:z.number().int(),
    preview:z.string().length(64), permissionConfirmed:z.literal(true), confirmed:z.literal(true),
  }),
] as const;
type Command = z.infer<(typeof contactInputs)[number]>;
const subject = "Invitation to create your ACES Careers profile";
const body = [
  "Hello,",
  "The ACES Intelligence recruitment team would like to invite you to create a free ACES Careers profile for future project opportunities.",
  "Create your profile at https://careers.acesintelligence.xyz/signup using this email address. You can choose whether to join the talent pool and share your availability.",
  "This invitation is optional. It does not create an account, submit an application or guarantee work. If you are not interested, no action is needed.",
  "For questions or removal requests, email careers@acesintelligence.xyz.",
  "ACES Intelligence Recruitment",
].join("\n\n");

type State = "accepted" | "failed" | "uncertain";
type Delivery = (emails:string[],batch:string)=>Promise<State>;
function liveDelivery(): Delivery | undefined {
  const config = applicantEmailConfiguration();
  if (!config || isMockMailDeliveryOnly() || process.env.VERCEL_ENV!=="production") return;
  return async (emails,batch) => {
    const client = new Resend(process.env.RESEND_API_KEY);
    // A separate message per person, never a shared To, Cc or Bcc list.
    const result = await client.batch.send(
      emails.map(to => ({from:config.from,to:[to],subject,text:body,replyTo:"careers@acesintelligence.xyz"})),
      {idempotencyKey:"careers-contact/"+batch},
    );
    if (result.data?.data?.length===emails.length && result.data.data.every(item=>item.id))
      return "accepted";
    if (result.error && ["validation_error","invalid_from_address","invalid_api_key","missing_api_key"].includes(result.error.name))
      return "failed";
    return "uncertain";
  };
}

const fields = `SELECT email, full_name AS name, invite_state AS state,
  json_extract(profile,'$.role') AS role, json_extract(profile,'$.source') AS source,
  json_extract(profile,'$.domain') AS domain, json_extract(profile,'$.status') AS status,
  json_extract(profile,'$.check') AS warning FROM bench_contacts`;
const allowed = "(invite_state IS NULL OR invite_state='failed')";
const permission = `EXISTS (SELECT 1 FROM applicants a JOIN p5_recruiters r ON r.actor=a.id
  WHERE a.id=? AND a.banned=0 AND a.email_verified=1 AND a.role IN ('admin','super_admin'))`;

// The workforce route verifies the session, origin and current recruiter binding first.
export async function runContacts(actor:string,cmd:Command,delivery=liveDelivery) {
  const client = db().$client;
  check((await client.execute({sql:"SELECT 1 WHERE "+permission,args:[actor]})).rows.length===1);
  if (cmd.op==="contactList") {
    const rows = await client.execute(fields+" ORDER BY full_name COLLATE NOCASE, email");
    return {rows:rows.rows};
  }
  const emails = [...new Set(cmd.emails)].sort();
  const args = [JSON.stringify(emails)];
  const recipients = (await client.execute({
    sql:fields+" WHERE "+allowed+" AND email IN (SELECT value FROM json_each(?)) ORDER BY email",args,
  })).rows;
  const now = Date.now();
  const batch = cmd.op==="contactPreview" ? randomUUID() : cmd.batch;
  const expires = cmd.op==="contactPreview" ? now+600000 : cmd.expires;
  const preview = createHash("sha256").update(JSON.stringify([
    actor,batch,expires,recipients.map(r=>[r.email,r.name,r.role,r.source,r.status,r.warning]),subject,body,
  ])).digest("hex");
  if (cmd.op==="contactPreview") {
    // No delivery, reservation, outbox, account or consent changes during review.
    return {recipients,skipped:emails.length-recipients.length,subject,body,preview,batch,expires,
      enabled:!!delivery()};
  }
  check(cmd.confirmed && cmd.permissionConfirmed && expires>now && expires<=now+600000,409);
  check(emails.length===recipients.length && preview===cmd.preview,409);
  const send = delivery();
  check(send,409);
  // Atomically reserve the entire reviewed selection or none. New signups and
  // parallel invitations invalidate a stale preview before delivery.
  const claim = await client.execute({
    sql:`WITH selected AS MATERIALIZED (
      SELECT email FROM bench_contacts WHERE ${allowed}
      AND email IN (SELECT value FROM json_each(?))
    )
    INSERT INTO contact_invitations(batch,email,recruiter,created,state)
    SELECT ?,email,?,?,'sending' FROM selected
    WHERE (SELECT count(*) FROM selected)=? AND ${permission}
    AND NOT EXISTS (SELECT 1 FROM contact_invitations WHERE batch=?)`,
    args:[...args,batch,actor,now,emails.length,actor,batch],
  });
  check(claim.rowsAffected===emails.length,409);
  let state:State;
  try { state=await send(emails,batch); } catch { state="uncertain"; }
  await client.execute({
    sql:"UPDATE contact_invitations SET state=? WHERE batch=? AND recruiter=? AND state='sending'",
    args:[state,batch,actor],
  });
  return {state,count:emails.length};
}
