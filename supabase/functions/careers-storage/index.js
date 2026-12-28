// Deploy with the SHA-256 digest of a random 256-bit Careers server key.
// The key itself belongs only in the Careers server environment.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { timingSafeEqual, createHash } from "node:crypto";

const expected = "SERVER_KEY_SHA256";
const db = createClient(
  Deno.env.get("SUPABASE_URL"),
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
function reply(status, data = {}) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405);
  const key = req.headers.get("x-careers-key") || "";
  const digest = createHash("sha256").update(key).digest("hex");
  if (
    expected.length !== 64 ||
    !timingSafeEqual(
      new TextEncoder().encode(digest),
      new TextEncoder().encode(expected),
    )
  )
    return reply(401);
  try {
    const { action, path } = await req.json();
    if (typeof path !== "string") return reply(400);
    const bucket = /^resumes\/[\w-]{1,128}\/[a-f0-9-]{36}\.(pdf|docx)$/.test(
      path,
    )
      ? "careers-resumes"
      : /^job-headers\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(path)
        ? "careers-headers"
        : null;
    if (!bucket) return reply(400);
    const files = db.storage.from(bucket);
    if (action === "upload") {
      const { data, error } = await files.createSignedUploadUrl(path, {
        upsert: false,
      });
      return error ? reply(502) : reply(200, { url: data.signedUrl });
    }
    if (action === "read") {
      const { data, error } = await files.createSignedUrl(path, 90);
      if (error)
        return reply(
          error.code === "NoSuchKey" || error.message === "Object not found"
            ? 404
            : 502,
        );
      return reply(200, { url: data.signedUrl });
    }
    if (action === "discard" && bucket === "careers-resumes") {
      const { error } = await files.remove([path]);
      return reply(error ? 502 : 200);
    }
    return reply(400);
  } catch {
    return reply(502);
  }
});
