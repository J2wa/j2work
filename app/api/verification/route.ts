import { perform, must } from "@/lib/verification/server";
import { respond, privateHeaders } from "@/lib/verification/http";
export const POST = respond(async (req, id) => {
  must(
    Number(req.headers.get("content-length")) < 150000,
    "Submission too large.",
    413,
  );
  return Response.json(await perform(id, await req.json()), {
    headers: privateHeaders,
  });
});
