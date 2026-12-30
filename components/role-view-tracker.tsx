"use client";

import { useEffect, useRef } from "react";
import { trackCareersEvent } from "@/lib/analytics-client";

export function RoleViewTracker({
  jobId,
  flowType,
}: {
  jobId: string;
  flowType: "standard" | "project";
}) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    trackCareersEvent({
      eventName: "role_view",
      flowType,
      jobId,
    });
  }, [jobId, flowType]);
  return null;
}
