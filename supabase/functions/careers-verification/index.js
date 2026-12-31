// Separate server-only storage gateway. Deployment substitutes the existing Careers server-key digest.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { timingSafeEqual, createHash } from "node:crypto";
const expected = "SERVER_KEY_SHA256";
const bucket = "careers-verification";
const storage = createClient(
  Deno.env.get("SUPABASE_URL"),
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
).storage;
const reply = (status, body = null) =>
  new Response(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/octet-stream",
    },
  });
Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405);
  const digest = createHash("sha256")
    .update(req.headers.get("x-careers-key") || "")
    .digest("hex");
  const encoder = new TextEncoder();
  if (
    expected.length !== 64 ||
    !timingSafeEqual(encoder.encode(digest), encoder.encode(expected))
  )
    return reply(401);
  const action = req.headers.get("x-operation"),
    id = req.headers.get("x-object");
  try {
    if (action === "initialize") {
      const check = await storage.getBucket(bucket);
      if (!check.data)
        await storage.createBucket(bucket, {
          public: false,
          fileSizeLimit: 4200000,
          allowedMimeTypes: ["application/octet-stream"],
        });
      const { data } = await storage.getBucket(bucket);
      return reply(data?.public === false ? 204 : 503);
    }
    if (!id || !/^\w{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))
      return reply(400);
    const files = storage.from(bucket),
      path = id + ".bin";
    if (action === "write") {
      const body = await req.arrayBuffer();
      if (body.byteLength < 29 || body.byteLength > 4200000) return reply(413);
      const { error } = await files.upload(path, body, {
        contentType: "application/octet-stream",
        upsert: false,
      });
      return reply(error ? 502 : 204);
    }
    if (action === "read") {
      const { data, error } = await files.download(path);
      return error ? reply(404) : reply(200, data);
    }
    if (action === "delete") {
      const { error } = await files.remove([path]);
      return reply(error ? 502 : 204);
    }
    return reply(400);
  } catch {
    return reply(503);
  }
});
