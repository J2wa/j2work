"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CANONICAL_LANGUAGES } from "@/lib/role-metadata";
import { type Card } from "@/lib/linguists/model";
import styles from "./ui.module.css";
export { styles };
export const date = (n: number) =>
  new Date(n).toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export function useCommand() {
  const [message, setMessage] = useState("");
  const [busy, transition] = useTransition();
  const router = useRouter();
  function send<T = unknown>(
    body: unknown,
    done?: (r: T) => void,
    success = "",
  ) {
    setMessage("");
    transition(async () => {
      try {
        const res = await fetch("/api/linguists", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) {
          setMessage(data.error || "Please try again.");
          return;
        }
        done?.(data);
        setMessage(success);
        router.refresh();
      } catch {
        setMessage("Connection interrupted. Refresh to check your progress.");
      }
    });
  }
  return {
    busy,
    send,
    notice: message ? (
      <p className={styles.notice} role="status">
        <span>{message}</span>
        <button
          type="button"
          onClick={() => setMessage("")}
          aria-label="Dismiss"
        >
          ×
        </button>
      </p>
    ) : busy ? (
      <p role="status" className={styles.notice}>
        Updating…
      </p>
    ) : null,
  };
}
export type Send = ReturnType<typeof useCommand>["send"];
export function Options({ values }: { values: readonly string[] }) {
  return values.map((v) => <option key={v}>{v}</option>);
}
export function LanguagesList() {
  return (
    <datalist id="language-list">
      <Options values={CANONICAL_LANGUAGES} />
    </datalist>
  );
}
export function Badges({ card }: { card: Card }) {
  const verified = card.attempts.filter((a) => a.state === "Passed");
  return (
    <div className={styles.row}>
      {card.background === "First language" &&
        !verified.some((a) => a.track === "Background") && (
          <span className={styles.tag}>Native declared</span>
        )}
      {verified.map((a) => (
        <span className={styles.ok} key={a.id}>
          {a.track === "Background"
            ? "Native declaration reviewed"
            : a.label + " ✓"}
        </span>
      ))}
      {!verified.length && <span className={styles.tag}>Self-reported</span>}
    </div>
  );
}
