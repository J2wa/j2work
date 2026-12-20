import { z } from "zod";
import { db } from "@/lib/db";
import { actorId, query, snapshot, recruiter } from "@/lib/p5-bench";
import { receive, reply, denied, check } from "@/lib/p5-local";

const requests = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("availability"), ref: z.uuid() }),
  z.strictObject({ op: z.literal("eligibility"), applicant: actorId }),
  z.strictObject({ op: z.literal("recruiter"), actor: actorId }),
  z.strictObject({
    op: z.literal("personalEmail"),
    applicant: actorId,
    employeeId: z.uuid(),
  }),
  z.strictObject({
    op: z.literal("company.exit"),
    employeeId: z.uuid(),
    exitId: z.uuid(),
  }),
]);
export async function POST(req: Request) {
  try {
    const b = requests.parse(
      await receive(
        req,
        async (id, at) =>
          !!(
            await query(
              "INSERT OR IGNORE INTO p5_nonces VALUES(?,?) RETURNING id",
              id,
              at,
            )
          )[0],
      ),
    );
    if (b.op === "availability") {
      const row = (
        await query(
          `SELECT p.seq sequence,(a.talent_pool_opt_in AND a.email_verified AND NOT a.banned AND NOT p.ambiguous AND p.hours>0 AND coalesce(p.confirmed,0)>=?) matching FROM p5_profiles p JOIN applicants a ON a.id=p.applicant WHERE p.ref=?`,
          Date.now() - 30 * 86400000,
          b.ref,
        )
      )[0];
      check(row);
      return reply(row);
    }
    if (b.op === "eligibility") return reply(await snapshot(b.applicant));
    if (b.op === "recruiter")
      return reply({ authorized: await recruiter(b.actor) });
    if (b.op === "personalEmail") {
      const exited = (
        await query("SELECT 1 FROM p5_exits WHERE employee=?", b.employeeId)
      )[0];
      check(!exited, 403);
      const row = (
        await query(
          "SELECT email, email_verified, banned FROM applicants WHERE id=?",
          b.applicant,
        )
      )[0];
      if (!row || Number(row.email_verified) !== 1 || Number(row.banned) === 1) {
        return reply({ verified: false });
      }
      return reply({ verified: true, personalEmail: String(row.email) });
    }
    const prior = (
      await query("SELECT exit_id FROM p5_exits WHERE employee=?", b.employeeId)
    )[0];
    if (prior) check(prior.exit_id === b.exitId, 409);
    // Remove only the authenticated staff binding. Keep applicant records and access separate.
    await db().$client.batch(
      [
        "UPDATE p5_outreach SET state='suppressed' WHERE state='queued' AND recruiter IN (SELECT actor FROM p5_recruiters WHERE employee=?)",
        "DELETE FROM sessions WHERE user_id IN (SELECT actor FROM p5_recruiters WHERE employee=?)",
        "UPDATE applicants SET role='user' WHERE id IN (SELECT actor FROM p5_recruiters WHERE employee=?)",
        "DELETE FROM p5_recruiters WHERE employee=?",
        "INSERT OR IGNORE INTO p5_exits VALUES(?,?)",
      ].map((sql, i) => ({
        sql,
        args: i === 4 ? [b.employeeId, b.exitId] : [b.employeeId],
      })),
      "write",
    );
    return reply({ state: "revoked" });
  } catch (e) {
    return denied(e);
  }
}
