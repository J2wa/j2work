import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
// Daily expiry sweep. The only possible operation deletes already-expired clips.
export async function GET(req: Request) {
  if (
    process.env.CRON_SECRET &&
    req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  await db().$client.execute(
    "DELETE FROM linguist_audio WHERE expires <= unixepoch()*1000",
  );
  return new Response(null, { status: 204 });
}
