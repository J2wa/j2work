"use client";

import { useState } from "react";
import { UserCheck, Zap } from "lucide-react";
import type { FormSpec } from "@/lib/intake";
import { SignupForm } from "./signup-form";
import { SpecialistPoolForm } from "./specialist-pool-form";

export function TalentPoolEntry({
  next,
  job,
}: {
  next?: string;
  job?: { id: string; title: string; intakeForm: FormSpec | null };
}) {
  const [mode, setMode] = useState<"account" | "quick">("account");

  return (
    <div className="talent-pool-entry">
      <div
        className="talent-pool-switch"
        role="tablist"
        aria-label="Choose how to join the talent pool"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "account"}
          onClick={() => setMode("account")}
          className="talent-pool-tab"
        >
          <UserCheck size={17} aria-hidden="true" />
          <span>
            <strong>Create full profile</strong>
            <small>Creates an account · Track applications &amp; assessments</small>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "quick"}
          onClick={() => setMode("quick")}
          className="talent-pool-tab"
        >
          <Zap size={17} aria-hidden="true" />
          <span>
            <strong>Quick specialist registration</strong>
            <small>No account created · Updates arrive by email</small>
          </span>
        </button>
      </div>

      {mode === "account" ? (
        <>
          <p className="talent-pool-note">
            <strong>What this saves:</strong> Your contact details, work
            preferences, optional résumé, and skills inside an ACES Careers
            account. Future talent-pool matching is optional and controlled in
            My profile. Updates appear in My applications, My profile, and by
            email.
          </p>
          <SignupForm next={next} job={job} talentPoolIntent embedded />
        </>
      ) : (
        <div className="talent-pool-quick">
          <SpecialistPoolForm />
        </div>
      )}
    </div>
  );
}
