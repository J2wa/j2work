import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { isAdminRole } from "@/lib/admin";
import { db } from "@/lib/db";
import {
  domainExpertProofFiles,
  domainExpertProofs,
  user,
} from "@/lib/db/schema";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { vault } from "@/lib/verification/storage";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const account = await db().query.user.findFirst({
      where: eq(user.id, session.user.id),
      columns: { id: true, role: true, banned: true },
    });
    if (!account || account.banned) {
      return fail("Account access is unavailable.", 403);
    }

    const { fileId } = await params;
    const fileRow = await db().query.domainExpertProofFiles.findFirst({
      where: eq(domainExpertProofFiles.id, fileId),
    });
    if (!fileRow) return fail("Proof file not found.", 404);

    if (
      fileRow.applicantId !== account.id &&
      !isAdminRole(String(account.role))
    ) {
      return fail("Permission denied.", 403);
    }

    const bytes = await vault("read", fileRow.id);
    const safeName = fileRow.fileName.replace(/["\r\n]/g, "_");
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": fileRow.mimeType,
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return serviceError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const account = await db().query.user.findFirst({
      where: eq(user.id, session.user.id),
      columns: { id: true, banned: true },
    });
    if (!account || account.banned) {
      return fail("Account access is unavailable.", 403);
    }

    const { fileId } = await params;
    const fileRow = await db().query.domainExpertProofFiles.findFirst({
      where: eq(domainExpertProofFiles.id, fileId),
    });
    if (!fileRow) return fail("Proof file not found.", 404);
    if (fileRow.applicantId !== account.id) {
      return fail("Permission denied.", 403);
    }

    const proof = await db().query.domainExpertProofs.findFirst({
      where: eq(domainExpertProofs.id, fileRow.proofId),
    });
    if (proof?.status === "approved") {
      return fail("Approved proof files cannot be removed.", 409);
    }

    await db()
      .delete(domainExpertProofFiles)
      .where(eq(domainExpertProofFiles.id, fileRow.id));

    vault("delete", fileRow.id).catch(() => undefined);

    return Response.json({ ok: true });
  } catch (error) {
    return serviceError(error);
  }
}
