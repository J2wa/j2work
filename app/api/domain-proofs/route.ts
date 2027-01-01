import { NextRequest } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  domainExpertProofFiles,
  domainExpertProofs,
  user,
} from "@/lib/db/schema";
import { fail, sameOrigin, serviceError } from "@/lib/http";
import { allowUpload } from "@/lib/limits";
import { vault } from "@/lib/verification/storage";
import {
  MAX_PROOF_FILES_PER_DOMAIN,
  MAX_PROOF_FILE_BYTES,
  domainProofSubmitSchema,
  hasProfilePhoto,
  sanitizeProofFileName,
  sniffProofFile,
  type ApplicantDomainProofDTO,
} from "@/lib/assessment-gates";

function mapProof(
  proof: typeof domainExpertProofs.$inferSelect,
  files: (typeof domainExpertProofFiles.$inferSelect)[],
): ApplicantDomainProofDTO {
  return {
    id: proof.id,
    domain: proof.domain,
    credentialTitle: proof.credentialTitle,
    proofSummary: proof.proofSummary,
    supportingUrl: proof.supportingUrl,
    status: proof.status,
    reviewerNotes: proof.reviewerNotes,
    reviewedAt: proof.reviewedAt ? proof.reviewedAt.toISOString() : null,
    createdAt: proof.createdAt.toISOString(),
    updatedAt: proof.updatedAt.toISOString(),
    files: files.map((f) => ({
      id: f.id,
      proofId: f.proofId,
      fileName: f.fileName,
      mimeType: f.mimeType,
      sizeBytes: f.sizeBytes,
      createdAt: f.createdAt.toISOString(),
    })),
  };
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) return fail("Please sign in.", 401);

    const account = await db().query.user.findFirst({
      where: eq(user.id, session.user.id),
      columns: { id: true, banned: true },
    });
    if (!account || account.banned) {
      return fail("Account access is unavailable.", 403);
    }

    const [proofs, files] = await Promise.all([
      db()
        .select()
        .from(domainExpertProofs)
        .where(eq(domainExpertProofs.applicantId, account.id))
        .orderBy(desc(domainExpertProofs.updatedAt)),
      db()
        .select()
        .from(domainExpertProofFiles)
        .where(eq(domainExpertProofFiles.applicantId, account.id))
        .orderBy(desc(domainExpertProofFiles.createdAt)),
    ]);

    return Response.json(
      {
        proofs: proofs.map((p) =>
          mapProof(
            p,
            files.filter((f) => f.proofId === p.id),
          ),
        ),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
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

    if (!hasProfilePhoto(account.image)) {
      return Response.json(
        {
          error:
            "Upload a profile photo first before submitting domain expert proof.",
          code: "profile_photo_required",
        },
        { status: 403 },
      );
    }

    if (!(await allowUpload(account.id))) {
      return fail("Upload limit reached. Try again later.", 429);
    }

    if (Number(request.headers.get("content-length")) > 13_500_000) {
      return fail("Total upload size is too large (max 4 MB per file).", 413);
    }

    const formData = await request.formData().catch(() => null);
    if (!formData) return fail("Invalid form submission.", 400);

    const parsed = domainProofSubmitSchema.safeParse({
      domain: String(formData.get("domain") ?? ""),
      credentialTitle: String(formData.get("credentialTitle") ?? ""),
      proofSummary: String(formData.get("proofSummary") ?? ""),
      supportingUrl: String(formData.get("supportingUrl") ?? ""),
    });
    if (!parsed.success) {
      return fail(parsed.error.issues[0].message, 400);
    }

    const uploadedFiles = formData
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    if (uploadedFiles.length > MAX_PROOF_FILES_PER_DOMAIN) {
      return fail(
        `You can upload up to ${MAX_PROOF_FILES_PER_DOMAIN} proof files per domain.`,
        400,
      );
    }

    const validatedFiles: {
      id: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      buffer: Buffer;
    }[] = [];

    for (const file of uploadedFiles) {
      if (file.size > MAX_PROOF_FILE_BYTES) {
        return fail("Each proof file must be 4 MB or smaller.", 400);
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const sniffed = sniffProofFile(bytes);
      if (!sniffed) {
        return fail(
          "Upload valid PDF, JPG, PNG, or WebP proof files.",
          400,
        );
      }
      validatedFiles.push({
        id: crypto.randomUUID(),
        fileName: sanitizeProofFileName(file.name, sniffed.ext),
        mimeType: sniffed.mime,
        sizeBytes: bytes.byteLength,
        buffer: Buffer.from(bytes),
      });
    }

    const existing = await db().query.domainExpertProofs.findFirst({
      where: and(
        eq(domainExpertProofs.applicantId, account.id),
        eq(domainExpertProofs.domain, parsed.data.domain),
      ),
    });

    if (existing && existing.status === "approved") {
      return fail(
        "Your proof for this domain is already approved.",
        409,
      );
    }

    const existingFiles = existing
      ? await db()
          .select()
          .from(domainExpertProofFiles)
          .where(eq(domainExpertProofFiles.proofId, existing.id))
      : [];

    const totalFileCount = existingFiles.length + validatedFiles.length;
    if (totalFileCount > MAX_PROOF_FILES_PER_DOMAIN) {
      return fail(
        `Limit of ${MAX_PROOF_FILES_PER_DOMAIN} files per domain reached. Remove an existing file before adding another.`,
        400,
      );
    }

    if (totalFileCount === 0 && !parsed.data.supportingUrl) {
      return fail(
        "Upload at least one proof document/image or provide a verifiable https:// link.",
        400,
      );
    }

    // Write encrypted blobs to vault before committing DB metadata rows.
    const writtenIds: string[] = [];
    try {
      for (const vf of validatedFiles) {
        await vault("write", vf.id, vf.buffer);
        writtenIds.push(vf.id);
      }
    } catch (err) {
      await Promise.all(
        writtenIds.map((id) => vault("delete", id).catch(() => undefined)),
      );
      throw err;
    }

    const now = new Date();
    const proofId = existing?.id ?? crypto.randomUUID();

    await db().transaction(async (tx) => {
      if (existing) {
        await tx
          .update(domainExpertProofs)
          .set({
            credentialTitle: parsed.data.credentialTitle,
            proofSummary: parsed.data.proofSummary,
            supportingUrl: parsed.data.supportingUrl,
            status: "pending",
            reviewerNotes: null,
            reviewedBy: null,
            reviewedAt: null,
            updatedAt: now,
          })
          .where(eq(domainExpertProofs.id, existing.id));
      } else {
        await tx.insert(domainExpertProofs).values({
          id: proofId,
          applicantId: account.id,
          domain: parsed.data.domain,
          credentialTitle: parsed.data.credentialTitle,
          proofSummary: parsed.data.proofSummary,
          supportingUrl: parsed.data.supportingUrl,
          status: "pending",
          reviewerNotes: null,
          reviewedBy: null,
          reviewedAt: null,
          createdAt: now,
          updatedAt: now,
        });
      }

      for (const vf of validatedFiles) {
        await tx.insert(domainExpertProofFiles).values({
          id: vf.id,
          proofId,
          applicantId: account.id,
          fileName: vf.fileName,
          mimeType: vf.mimeType,
          sizeBytes: vf.sizeBytes,
          createdAt: now,
        });
      }
    });

    const [savedProof, savedFiles] = await Promise.all([
      db().query.domainExpertProofs.findFirst({
        where: eq(domainExpertProofs.id, proofId),
      }),
      db()
        .select()
        .from(domainExpertProofFiles)
        .where(eq(domainExpertProofFiles.proofId, proofId))
        .orderBy(desc(domainExpertProofFiles.createdAt)),
    ]);

    return Response.json(
      { proof: mapProof(savedProof!, savedFiles) },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return serviceError(error);
  }
}
