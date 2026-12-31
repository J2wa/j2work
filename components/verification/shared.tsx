"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { type Case, type Evidence, badges } from "@/lib/verification/model";
import { styles as s } from "../linguists/shared";
export { s };
export async function request<T>(
  data: unknown,
  query = "",
  file?: Blob,
): Promise<T> {
  const response = await fetch("/api/verification" + query, {
    method: "POST",
    headers: {
      "Content-Type": file ? "application/octet-stream" : "application/json",
    },
    body: file || JSON.stringify(data),
  });
  if (!response.ok)
    throw Error(
      (await response.json().catch(() => null))?.error ||
        "Could not process your request. Try again.",
    );
  return response.json();
}
export function usePanel() {
  const [message, note] = useState(""),
    [busy, wait] = useState(false),
    router = useRouter();
  async function run(fn: () => Promise<void>, done = "") {
    wait(true);
    note("");
    try {
      await fn();
      router.refresh();
      note(done);
      return true;
    } catch (e) {
      note(e instanceof Error ? e.message : "Please try again.");
      return false;
    } finally {
      wait(false);
    }
  }
  return {
    run,
    busy,
    notice: (message || busy) && (
      <p className={s.notice} role="status">
        {busy ? "Updating…" : message}
        {!busy && (
          <button type="button" onClick={() => note("")}>
            OK
          </button>
        )}
      </p>
    ),
  };
}
export function Tags({ c }: { c: Case }) {
  return (
    <div className={s.row}>
      <span className={s.tag}>{c.state}</span>
      {badges(c.decisions).map((b) => (
        <span className={s.ok} key={b}>
          {b}
        </span>
      ))}
    </div>
  );
}
export function Proof({ item, id }: { item: Evidence; id: string }) {
  const url =
    "/api/verification/file?case=" +
    encodeURIComponent(id) +
    "&id=" +
    encodeURIComponent(item.id);
  return item.mime === "audio/wav" ? (
    <div>
      <small>Saved · {item.seconds.toFixed(1)} seconds</small>
      <audio preload="none" controls src={url} />
    </div>
  ) : (
    <a target="_blank" rel="noreferrer" href={url}>
      View saved document ↗
    </a>
  );
}
export function Downloads({ ids, token }: { ids: string[]; token?: boolean }) {
  const [msg, set] = useState("");
  async function get(format: string) {
    set("Preparing download…");
    try {
      const r = await fetch("/api/verification/package", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "x-review-token": location.hash.slice(1) } : {}),
        },
        body: JSON.stringify({ ids, format }),
      });
      if (!r.ok)
        throw Error(
          (await r.json().catch(() => null))?.error || "Download unavailable.",
        );
      const url = URL.createObjectURL(await r.blob()),
        a = document.createElement("a");
      a.href = url;
      a.download = "ACES-Candidates." + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      set("");
    } catch (e) {
      set(e instanceof Error ? e.message : "Download interrupted.");
    }
  }
  return (
    <div className={s.row}>
      {["pdf", "xlsx", "zip"].map((f) => (
        <button
          key={f}
          disabled={msg === "Preparing download…" || (!ids.length && !token)}
          onClick={() => get(f)}
        >
          {f === "xlsx"
            ? "Excel"
            : f === "pdf"
              ? "PDF report"
              : "Candidate ZIP"}
        </button>
      ))}
      <small role="status">{msg}</small>
    </div>
  );
}
