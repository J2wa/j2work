import { eq } from "drizzle-orm";
import { isAdminRole } from "@/lib/admin";
import { hasProfilePhoto } from "@/lib/assessment-gates";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { perform, must } from "@/lib/verification/server";
import { respond, privateHeaders } from "@/lib/verification/http";

export const POST = respond(async (req, id) => {
  must(
    Number(req.headers.get("content-length")) < 150000,
    "Submission too large.",
    413,
  );
  const body = await req.json();
  const action = String((body as { action?: unknown } | null)?.action || "");
  if (action === "start" || action === "save") {
    const account = await db().query.user.findFirst({
      where: eq(user.id, id),
      columns: { role: true, image: true },
    });
    if (
      account &&
      !isAdminRole(String(account.role)) &&
      !hasProfilePhoto(account.image)
    ) {
      return Response.json(
        {
          error:
            "Upload a profile photo first before starting or saving verification.",
          code: "profile_photo_required",
        },
        { status: 403, headers: privateHeaders },
      );
    }
  }
  return Response.json(await perform(id, body), {
    headers: privateHeaders,
  });
});
