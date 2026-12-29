"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";

export function ShareRoleButton() {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      className="button small secondary"
      onClick={() => void copyLink()}
      aria-live="polite"
    >
      {copied ? (
        <>
          <Check size={15} aria-hidden="true" /> Link copied
        </>
      ) : (
        <>
          <Link2 size={15} aria-hidden="true" /> Copy role link
        </>
      )}
    </button>
  );
}
