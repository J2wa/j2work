"use client";

import { LogOut, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const [busy, setBusy] = useState(false);

  async function signOut() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error();
      try { for(const key of Object.keys(sessionStorage)) if(key.startsWith("aces-intake:"))sessionStorage.removeItem(key) }catch{}
      // Drop the signed-in router cache and load a fresh login page.
      window.location.replace("/login");
    } catch {
      toast.error("Could not sign out. Please retry.");
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className={`signout shrink-0 whitespace-nowrap${compact ? " signout-compact" : ""}`}
      aria-busy={busy}
      aria-label={compact ? (busy ? "Signing out" : "Sign out") : undefined}
      title={compact ? (busy ? "Signing out…" : "Sign out") : undefined}
      disabled={busy}
      onClick={signOut}
    >
      {busy ? (
        <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
      ) : (
        <LogOut size={16} aria-hidden="true" />
      )}
      <span className={compact ? "signout-label" : undefined}>
        {busy ? "Signing out…" : "Sign out"}
      </span>
    </button>
  );
}
