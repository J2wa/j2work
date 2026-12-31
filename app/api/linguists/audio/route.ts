import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { adminAccess } from "@/lib/admin";
import { fail, serviceError } from "@/lib/http";
export async function GET(req: NextRequest) {
  try {
    const access = await adminAccess(req.headers);
    if (access.error) return access.error;
    const q = req.nextUrl.searchParams;
    const { rows } = await db().$client.execute({
      sql: `SELECT v.mime,v.data FROM linguist_audio v JOIN linguist_attempts a ON v.attempt=a.id
 WHERE v.attempt=? AND v.slot=? AND a.assigned=? AND a.claimed>? AND v.expires>?`,
      args: [
        q.get("id"),
        q.get("slot"),
        access.user!.id,
        Date.now() - 3600000,
        Date.now(),
      ],
    });
    if (!rows.length) return fail("Sample unavailable.", 404);
    return new Response(rows[0].data as ArrayBuffer, {
      headers: {
        "Content-Type": String(rows[0].mime),
        "Cache-Control": "private, no-store",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (e) {
    return serviceError(e);
  }
}
