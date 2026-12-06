import { NextRequest } from "next/server";
import { adminAccess } from "@/lib/admin";
import {
  getSpecialistBenchSummary,
  querySpecialistBench,
} from "@/lib/admin-specialists";
import {
  isCalibrationDomain,
  isQualityTier,
  isShiftAvailability,
} from "@/lib/calibration-catalog";
import { serviceError } from "@/lib/http";

function parsePodReady(raw: string | null): boolean | undefined {
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return undefined;
}

export async function GET(request: NextRequest) {
  try {
    const access = await adminAccess();
    if (access.error) return access.error;

    const sp = request.nextUrl.searchParams;
    const q = (sp.get("q") || "").slice(0, 120).trim();
    const rawDomain = sp.get("domain");
    const rawTier = sp.get("quality_tier") ?? sp.get("qualityTier");
    const rawShift = sp.get("shift_availability") ?? sp.get("shiftAvailability");
    const rawPodReady = sp.get("pod_ready") ?? sp.get("podReady");

    const domain = isCalibrationDomain(rawDomain) ? rawDomain : undefined;
    const qualityTier = isQualityTier(rawTier) ? rawTier : undefined;
    const shiftAvailability = isShiftAvailability(rawShift)
      ? rawShift
      : undefined;
    const podReady = parsePodReady(rawPodReady);

    const [summary, specialists] = await Promise.all([
      getSpecialistBenchSummary(),
      querySpecialistBench({
        q,
        domain,
        qualityTier,
        shiftAvailability,
        podReady,
      }),
    ]);

    return Response.json({ summary, specialists });
  } catch (error) {
    return serviceError(error);
  }
}
