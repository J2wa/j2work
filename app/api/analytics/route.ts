import { discoveryPayload, countDiscovery } from "@/lib/discovery-metrics";
import { NextRequest } from "next/server";
import { funnelEventSchema, recordFunnelEvent } from "@/lib/analytics";
import { fail, sameOrigin } from "@/lib/http";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Invalid origin.", 403);
  const body = await request.json().catch(() => null);
  const discovery = discoveryPayload.safeParse(body);
  if (discovery.success) {
    await countDiscovery(discovery.data).catch(() => {});
    return Response.json({ accepted: true }, { status: 202 });
  }
  const parsed = funnelEventSchema.safeParse(body);
  if (!parsed.success) {
    return fail("Invalid analytics event payload.", 400);
  }
  await recordFunnelEvent(parsed.data);
  return Response.json({ accepted: true }, { status: 202 });
}
