import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { sameOrigin } from "@/lib/http";
import { actorId, input, query, run, publishProfile } from "@/lib/p5-bench";
import { pilot, reply, check, denied } from "@/lib/p5-local";

export async function POST(req: NextRequest) {
  try {
    check(pilot(), 404);
    check(sameOrigin(req));
    const s = await auth().api.getSession({ headers: req.headers });
    check(s, 401);
    const actor = actorId.parse(s.user.id);
    check(
      (
        await query(
          `SELECT 1 FROM applicants a JOIN sessions s ON s.user_id=a.id
 WHERE a.id=? AND s.id=? AND s.expires_at>? AND s.impersonated_by IS NULL AND a.email_verified=1 AND a.banned=0`,
          actor,
          s.session.id,
          Date.now(),
        )
      )[0],
    );
    const command = input.parse(await req.json());
    const result = await run(actor, command);
    if (
      command.op === "confirm" ||
      command.op === "withdraw" ||
      command.op === "vet"
    ) {
      await publishProfile(
        command.op === "vet" ? command.applicant : actor,
      ).catch(() => undefined);
    }
    return reply(result);
  } catch (e) {
    return denied(e);
  }
}
