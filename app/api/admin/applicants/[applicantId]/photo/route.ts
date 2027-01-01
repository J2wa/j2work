import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { adminAccess } from "@/lib/admin";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { fail, serviceError } from "@/lib/http";
import { vault } from "@/lib/verification/storage";
import { parseVaultPhotoRef } from "@/lib/assessment-gates";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ applicantId: string }> },
) {
  try {
    const access = await adminAccess();
    if (access.error) return access.error;

    const { applicantId } = await params;
    const account = await db().query.user.findFirst({
      where: eq(user.id, applicantId),
      columns: { image: true },
    });
    const ref = parseVaultPhotoRef(account?.image);
    if (!ref) return fail("Applicant photo not found.", 404);

    const bytes = await vault("read", ref.objectId);
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": ref.mime,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return serviceError(error);
  }
}
