"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { OnboardingConsent } from "@/lib/application-consent";
import { ONBOARDING_NOTICE_VERSION } from "@/lib/consent-constants";

export function ApplicationConsent({ applicationId, status, withdrawn }: {
  applicationId: string;
  status: OnboardingConsent;
  withdrawn: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [current, setCurrent] = useState(status === "current");

  async function save() {
    if (busy || (!current && !checked)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/applications/onboarding-consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId, decision: current ? "withdrawn" : "approved",
          version: ONBOARDING_NOTICE_VERSION,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "Unable to save your decision.");
      toast.success(current ? "Onboarding permission withdrawn." : "Onboarding approved for this application.");
      setCurrent(!current);
      setChecked(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-3 max-w-lg space-y-2 rounded-lg border p-3 text-sm" aria-label="Workzone onboarding">
      <strong>Workzone onboarding</strong>
      {withdrawn ? (
        <p>Consent was withdrawn. Contact recruitment for help with this application.</p>
      ) : (
        <>
          {current ? (
            <p>Onboarding is enabled for this application. Withdrawing permission stops pending onboarding and keeps your existing access.</p>
          ) : (
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1 shrink-0" checked={checked} disabled={busy}
                onChange={(event) => setChecked(event.target.checked)} />
              <span>I agree that ACES may use my name, email and application details to contact me and set up Workzone access for this role.</span>
            </label>
          )}
          <p className="text-xs text-muted">
            Your future job email preference stays the same.{" "}
            <a className="text-link" href="/privacy" target="_blank" rel="noopener noreferrer">Privacy notice</a>
          </p>
          <button type="button" className="button small secondary" disabled={busy || (!current && !checked)}
            onClick={() => void save()}>
            {busy ? "Saving…" : current ? "Withdraw permission" : "Approve onboarding"}
          </button>
          {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
        </>
      )}
    </section>
  );
}
