import type { FunnelEventInput } from "./analytics";

export function detectDeviceClass(): "mobile" | "desktop" | "unknown" {
  if (typeof window === "undefined") return "unknown";
  return window.innerWidth < 768 ? "mobile" : "desktop";
}

export function trackCareersEvent(
  event: Omit<FunnelEventInput, "deviceClass"> & {
    deviceClass?: FunnelEventInput["deviceClass"];
  },
) {
  if (typeof window === "undefined") return;
  const payload = JSON.stringify({
    eventName: event.eventName,
    deviceClass: event.deviceClass ?? detectDeviceClass(),
    flowType: event.flowType,
    ...(event.stepIndex != null ? { stepIndex: event.stepIndex } : {}),
    ...(event.durationMs != null ? { durationMs: event.durationMs } : {}),
    ...(event.jobId ? { jobId: event.jobId } : {}),
  });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/analytics", blob)) return;
    }
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Non-blocking best-effort telemetry.
  }
}

export function trackDiscovery(metric:"search"|"empty_search"|"shortcut"|"first_open",elapsed?:number){
  try{
    void fetch("/api/analytics",{method:"POST",headers:{"Content-Type":"application/json"},referrerPolicy:"no-referrer",keepalive:true,
      body:JSON.stringify({metric,device:detectDeviceClass(),elapsed})}).catch(()=>{});
  }catch{ /* Analytics should never delay a role link. */ }
}
