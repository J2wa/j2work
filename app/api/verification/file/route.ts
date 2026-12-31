import { upload, readFile } from "@/lib/verification/files";
import { must } from "@/lib/verification/server";
import { respond, privateHeaders } from "@/lib/verification/http";
export const POST = respond(async (req, id) => {
  const p = req.nextUrl.searchParams;
  must(
    Number(req.headers.get("content-length")) <= 4000000,
    "Use a file under 4 MB.",
    413,
  );
  return Response.json(
    await upload(
      id,
      p.get("case") || "",
      p.get("slot") || "",
      Buffer.from(await req.arrayBuffer()),
    ),
    { headers: privateHeaders },
  );
});
export const GET = respond(async (req, id) => {
  const p = req.nextUrl.searchParams;
  const f = await readFile(id, p.get("case") || "", p.get("id") || "");
  return new Response(new Uint8Array(f.bytes), {
    headers: {
      ...privateHeaders,
      "Content-Type": f.mime,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Disposition": "inline",
    },
  });
});
