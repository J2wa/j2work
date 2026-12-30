import { NextRequest } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { intakeDrafts } from "@/lib/db/schema";
import { fail, sameOrigin, serviceError } from "@/lib/http";

const SCOPE_PATTERN = /^[a-zA-Z0-9:_-]{1,120}$/;
const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;

const upsertSchema = z
  .object({
    scopeKey: z.string().regex(SCOPE_PATTERN, "Invalid draft scope."),
    specVersion: z.string().max(12000),
    cardRevision: z.string().max(160),
    draft: z.record(z.string(), z.unknown()),
  })
  .strict();

export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);
    const scopeKey = request.nextUrl.searchParams.get("scope") ?? "";
    if (!SCOPE_PATTERN.test(scopeKey)) {
      return fail("Invalid draft scope.", 400);
    }
    const row = await db()
      .select({
        draftJson: intakeDrafts.draftJson,
        specVersion: intakeDrafts.specVersion,
        cardRevision: intakeDrafts.cardRevision,
        updatedAt: intakeDrafts.updatedAt,
      })
      .from(intakeDrafts)
      .where(
        and(
          eq(intakeDrafts.applicantId, session.user.id),
          eq(intakeDrafts.scopeKey, scopeKey),
          gt(intakeDrafts.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!row.length) {
      return Response.json(
        { draft: null },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    let parsedDraft: unknown = null;
    try {
      parsedDraft = JSON.parse(row[0].draftJson);
    } catch {
      parsedDraft = null;
    }

    return Response.json(
      {
        draft: parsedDraft,
        specVersion: row[0].specVersion,
        cardRevision: row[0].cardRevision,
        updatedAt: row[0].updatedAt.toISOString(),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);
    const parsed = upsertSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message || "Invalid draft payload.", 400);
    }
    const draftJson = JSON.stringify(parsed.data.draft);
    if (draftJson.length > 65536) {
      return fail("Draft is too large to sync.", 413);
    }
    const now = new Date();
    const expiresAt = new Date(now.getTime() + DRAFT_TTL_MS);

    await db()
      .insert(intakeDrafts)
      .values({
        applicantId: session.user.id,
        scopeKey: parsed.data.scopeKey,
        specVersion: parsed.data.specVersion,
        cardRevision: parsed.data.cardRevision,
        draftJson,
        updatedAt: now,
        expiresAt,
      })
      .onConflictDoUpdate({
        target: [intakeDrafts.applicantId, intakeDrafts.scopeKey],
        set: {
          specVersion: parsed.data.specVersion,
          cardRevision: parsed.data.cardRevision,
          draftJson,
          updatedAt: now,
          expiresAt,
        },
      });

    return Response.json(
      { saved: true, updatedAt: now.toISOString() },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return fail("Invalid origin.", 403);
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);
    const scopeKey = request.nextUrl.searchParams.get("scope") ?? "";
    if (!SCOPE_PATTERN.test(scopeKey)) {
      return fail("Invalid draft scope.", 400);
    }
    await db()
      .delete(intakeDrafts)
      .where(
        and(
          eq(intakeDrafts.applicantId, session.user.id),
          eq(intakeDrafts.scopeKey, scopeKey),
        ),
      );
    return Response.json(
      { deleted: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}
