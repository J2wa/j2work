import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { allowUpload } from "@/lib/limits";
import { sniffImageExt } from "@/lib/job-images";
import { vault } from "@/lib/verification/storage";
import {
  MAX_PROFILE_PHOTO_BYTES,
  buildVaultPhotoRef,
  parseVaultPhotoRef,
} from "@/lib/assessment-gates";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const account = await db().query.user.findFirst({
      where: eq(user.id, session.user.id),
      columns: { image: true, banned: true },
    });
    if (!account || account.banned) {
      return fail("Account access is unavailable.", 403);
    }

    const ref = parseVaultPhotoRef(account.image);
    if (!ref) return fail("Profile photo not found.", 404);

    const bytes = await vault("read", ref.objectId);
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": ref.mime,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return serviceError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const account = await db().query.user.findFirst({
      where: eq(user.id, session.user.id),
      columns: { id: true, image: true, banned: true },
    });
    if (!account || account.banned) {
      return fail("Account access is unavailable.", 403);
    }

    if (!(await allowUpload(account.id))) {
      return fail("Upload limit reached. Try again later.", 429);
    }

    if (Number(request.headers.get("content-length")) > 2_400_000) {
      return fail("Choose a JPG, PNG, or WebP photo up to 2 MB.", 413);
    }

    const formData = await request.formData().catch(() => null);
    const file = formData?.get("photo");
    if (
      !(file instanceof File) ||
      file.size === 0 ||
      file.size > MAX_PROFILE_PHOTO_BYTES
    ) {
      return fail("Choose a JPG, PNG, or WebP photo up to 2 MB.", 400);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const ext = sniffImageExt(bytes);
    if (!ext) {
      return fail("Choose a valid JPG, PNG, or WebP image.", 400);
    }

    const newId = crypto.randomUUID();
    await vault("write", newId, Buffer.from(bytes));

    const previousRef = parseVaultPhotoRef(account.image);
    const nextRef = buildVaultPhotoRef(newId, ext);
    await db()
      .update(user)
      .set({ image: nextRef, updatedAt: new Date() })
      .where(eq(user.id, account.id));

    if (previousRef && previousRef.objectId !== newId) {
      vault("delete", previousRef.objectId).catch(() => undefined);
    }

    return Response.json(
      {
        hasPhoto: true,
        photoUrl: `/api/profile/photo?v=${Date.now()}`,
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}
