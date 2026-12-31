import { z } from "zod";
import { authorized, sheet, report, archive } from "@/lib/verification/export";
import { respond, privateHeaders } from "@/lib/verification/http";
export const maxDuration = 60;
export const POST = respond(async (req, who) => {
  const token = req.headers.get("x-review-token") || "";
  const { format, ids } = z
    .strictObject({
      format: z.enum(["zip", "pdf", "xlsx"]),
      ids: z.array(z.string().uuid()).max(10),
    })
    .parse(await req.json());
  const records = await authorized(
    [...new Set(ids)],
    who,
    token,
    "Downloaded " + format,
  );
  const type = {
    zip: "application/zip",
    pdf: "application/pdf",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  }[format];
  return new Response(
    format === "zip"
      ? archive(records)
      : new Uint8Array(
          format === "pdf" ? await report(records) : sheet(records),
        ),
    {
      headers: {
        ...privateHeaders,
        "Content-Type": type,
        "Content-Disposition":
          'attachment; filename="ACES-Candidates.' + format + '"',
      },
    },
  );
}, true);
