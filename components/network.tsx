"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  emptyFilters,
  type Command,
  type Filters,
  type Results,
  type Candidate,
} from "@/lib/network";
import { pathways, pathKeys, examNames } from "@/lib/intake";
import { DetailsList } from "./intake-fields";
type Job = {
  id: string;
  title: string;
  open: boolean;
  target: number;
  counts: Record<string, number>;
};
type PendingBulk = {
  op: "invite" | "assessment";
  item: string;
  targetLabel: string;
  ids: string[];
  recipients: Array<{
    id: string;
    name: string;
    email: string;
    willSkipReason: string | null;
  }>;
};
type BulkOutcome = {
  label: string;
  updated: number;
  requested: number;
  skipped: number;
  channel: "portal" | "shortlist";
  error?: string;
  retryCommand?: Command;
};
async function send(body: Command) {
  const response = await fetch("/api/admin/network", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "Recruitment request failed.");
  return data;
}
function download(rows: Candidate[], suffix: string) {
  const csv = [
    [
      "Name",
      "Email",
      "Interests",
      "Languages",
      "Skills",
      "Hours per week",
      "Verified credentials",
      "Shortlists",
      "Passed assessments",
    ],
    ...rows.map((r) => [
      r.name,
      r.email,
      r.details.paths.map((k) => pathways[k][0]).join(", ") ||
        r.roles.join(", "),
      r.details.values.languages,
      r.details.values.skills,
      r.hours,
      r.verified ? "Yes" : "No",
      r.lists.join(", "),
      r.assessments.join(", "),
    ]),
  ];
  const text = csv
    .map((row) =>
      row
        .map(
          (value) =>
            '"' +
            String(value ?? "")
              .replace(/^\s*[=+@\-\t\r]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }),
  );
  link.download = `ACES-recruitment-${suffix}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function Network({
  jobs,
  saved,
  lists,
}: {
  jobs: Job[];
  saved: { name: string; filters: Filters }[];
  lists: string[];
}) {
  const [f, set] = useState(emptyFilters),
    [active, apply] = useState(emptyFilters),
    [page, go] = useState(0);
  const [results, show] = useState<Results>(),
    [busy, wait] = useState(false),
    [ids, select] = useState<string[]>([]);
  const [name, rename] = useState(""),
    [job, choose] = useState(""),
    [exam, test] = useState(""),
    [list, group] = useState("");
  const [activeSavedName, setActiveSavedName] = useState<string | null>(null);
  const [pendingBulk, setPendingBulk] = useState<PendingBulk | null>(null);
  const [bulkOutcome, setBulkOutcome] = useState<BulkOutcome | null>(null);
  const router = useRouter();
  const filtered = jobs.filter((j) => !f.job || j.id === f.job);
  const activeJobObj = active.job ? jobs.find((j) => j.id === active.job) : null;
  const selectedJobObj = f.job ? jobs.find((j) => j.id === f.job) : null;
  const count = (s: string) =>
    filtered.reduce((n, j) => n + (j.counts[s] || 0), 0);
  const total = filtered.reduce(
    (n, j) => n + Object.values(j.counts).reduce((a, b) => a + b, 0),
    0,
  );
  async function run(
    action?: Command,
    p = 0,
    filters = f,
    meta?: { label: string; requested: number; channel: "portal" | "shortlist" },
  ) {
    wait(true);
    setBulkOutcome(null);
    try {
      if (action) {
        const result = await send(action);
        if (meta && result.count != null) {
          const updated = Number(result.count);
          const skipped = Math.max(0, meta.requested - updated);
          setBulkOutcome({
            label: meta.label,
            updated,
            requested: meta.requested,
            skipped,
            channel: meta.channel,
          });
          toast.success(
            `${updated} of ${meta.requested} updated${skipped > 0 ? ` · ${skipped} skipped` : ""}`,
          );
        } else {
          toast.success(
            result.count != null
              ? result.count + " of " + ids.length + " updated"
              : "Saved",
          );
        }
        setPendingBulk(null);
        router.refresh();
      }
      const data: Results = await send({ op: "search", filters, page: p });
      apply(filters);
      show(data);
      go(p);
      select([]);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Please try again.";
      if (action && meta) {
        setBulkOutcome({
          label: meta.label,
          updated: 0,
          requested: meta.requested,
          skipped: 0,
          channel: meta.channel,
          error: message,
          retryCommand: action,
        });
      }
      toast.error(message);
    } finally {
      wait(false);
    }
  }
  function openBulkPreview(op: "invite" | "assessment") {
    if (!results) return;
    const chosenItem = op === "invite" ? job : exam;
    if (!chosenItem || !ids.length) return;
    const targetLabel =
      op === "invite"
        ? jobs.find((j) => j.id === chosenItem)?.title || "Selected job"
        : examNames[chosenItem as keyof typeof examNames] || chosenItem;
    const recipients = results.rows
      .filter((r) => ids.includes(r.id))
      .map((r) => {
        let willSkipReason: string | null = null;
        if (!r.eligible) {
          willSkipReason = "Not eligible (opt-in or email verification required)";
        } else if (op === "invite" && r.invites.includes(chosenItem)) {
          willSkipReason = "Already invited to this project";
        } else if (op === "assessment" && r.assessments.includes(chosenItem)) {
          willSkipReason = "Already passed this assessment";
        }
        return { id: r.id, name: r.name, email: r.email, willSkipReason };
      });
    setBulkOutcome(null);
    setPendingBulk({ op, item: chosenItem, targetLabel, ids: [...ids], recipients });
  }
  const patch = (key: keyof Filters, v: string | number | boolean) => {
    setActiveSavedName(null);
    set({ ...f, [key]: v });
  };
  return (
    <>
      <div className="scope-banner" role="region" aria-label="Current audience scope">
        <div>
          <span className="status-badge">
            {selectedJobObj ? "Scope: Project applicants" : "Scope: Opted-in talent pool"}
          </span>
          <p className="mt-1">
            {selectedJobObj
              ? `Viewing submitted applications for "${selectedJobObj.title}".`
              : "Searching members who opted into future project matching."}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link className="text-link" href="/admin/specialists?view=pool">
            Quick specialist registrations →
          </Link>
          <Link className="text-link" href="/admin/specialists">
            Calibrated specialist bench →
          </Link>
        </div>
      </div>

      {saved.length > 0 && (
        <div className="quick-chip-bar" role="region" aria-label="Saved searches">
          <span className="quick-chip-label">Saved searches:</span>
          {saved.map((x) => (
            <button
              key={x.name}
              type="button"
              className="quick-chip"
              aria-pressed={activeSavedName === x.name}
              disabled={busy}
              onClick={() => {
                set(x.filters);
                setActiveSavedName(x.name);
                void run(undefined, 0, x.filters);
              }}
            >
              {x.name}
            </button>
          ))}
        </div>
      )}

      {lists.length > 0 && (
        <div className="quick-chip-bar" role="region" aria-label="Shortlists">
          <span className="quick-chip-label">Shortlists:</span>
          {lists.map((x) => (
            <button
              key={x}
              type="button"
              className="quick-chip"
              aria-pressed={f.shortlist === x}
              disabled={busy}
              onClick={() => {
                const next = { ...f, shortlist: f.shortlist === x ? "" : x };
                set(next);
                setActiveSavedName(null);
                void run(undefined, 0, next);
              }}
            >
              {x}
            </button>
          ))}
        </div>
      )}

      <fieldset disabled={busy}>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <div className="ac-grid">
            <label className="field">
              Search scope
              <select
                value={f.job}
                onChange={(e) => patch("job", e.target.value)}
              >
                <option value="">Opted-in talent pool</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                    {j.open ? "" : " (closed)"}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Pathway
              <select
                value={f.path}
                onChange={(e) => patch("path", e.target.value)}
              >
                <option value="">Any pathway</option>
                {pathKeys.map((k) => (
                  <option key={k} value={k}>
                    {pathways[k][0]}
                  </option>
                ))}
              </select>
            </label>
            {(
              [
                "q",
                "domain",
                "skills",
                "language",
                "country",
                "equipment",
              ] as const
            ).map((k, i) => (
              <label className="field" key={k}>
                {
                  [
                    "Name, email or keyword",
                    "Domain or specialization",
                    "Skills and tools",
                    "Languages or dialects",
                    "Country or city",
                    "Equipment",
                  ][i]
                }
                <input
                  maxLength={120}
                  value={f[k]}
                  onChange={(e) => patch(k, e.target.value)}
                />
              </label>
            ))}
            <label className="field">
              Minimum hours per week
              <input
                type="number"
                min={0}
                max={80}
                value={f.minimum || ""}
                onChange={(e) => patch("minimum", Number(e.target.value))}
              />
            </label>
            <label className="field">
              Shortlist
              <select
                value={f.shortlist}
                onChange={(e) => patch("shortlist", e.target.value)}
              >
                <option value="">All candidates</option>
                {lists.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
          <small>
            Separate search terms with commas to require each one. Availability
            uses the last 30 days.
          </small>
          <div className="ac-row">
            {(["available", "verified", "sample"] as const).map((k, i) => (
              <label key={k} className="ac-check">
                <input
                  type="checkbox"
                  checked={f[k]}
                  onChange={(e) => patch(k, e.target.checked)}
                />
                {["Available", "Verified credentials", "Has work sample"][i]}
              </label>
            ))}
          </div>
          <div className="ac-row">
            <button className="button">
              {busy ? "Working…" : "Search candidates"}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                set(emptyFilters);
                setActiveSavedName(null);
                setPendingBulk(null);
                setBulkOutcome(null);
                show(undefined);
                select([]);
              }}
            >
              Reset
            </button>
          </div>
          <div className="ac-row">
            <input
              style={{ maxWidth: 300 }}
              aria-label="Search name"
              placeholder="Name this search"
              maxLength={80}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <button
              type="button"
              className="text-link"
              disabled={!name.trim()}
              onClick={() => void run({ op: "save", name, filters: f })}
            >
              Save or update search
            </button>
          </div>
        </form>
        <section className="panel">
          <h2>{f.job ? filtered[0]?.title : "All jobs"} · Hiring progress</h2>
          <div className="ac-row">
            {[
              total + " applications",
              count("reviewing") + " reviewing",
              count("shortlisted") + " shortlisted",
              count("hired") + " hired",
              count("not_selected") + " not selected",
              filtered.reduce((a, j) => a + j.target, 0) + " planned hires",
            ].map((x) => (
              <span className="ac-chip" key={x}>
                {x}
              </span>
            ))}
          </div>
        </section>
        {results && (
          <>
            <div className="ac-row ac-between">
              <div>
                <h2 role="status">
                  {results.total} matches · Page {page + 1}
                </h2>
                <small className="text-muted">
                  Active scope:{" "}
                  <strong>
                    {activeJobObj
                      ? `Project applicants (${activeJobObj.title})`
                      : "Opted-in talent pool"}
                  </strong>
                  {active.shortlist ? ` · Shortlist: ${active.shortlist}` : ""}
                </small>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="button secondary small"
                  disabled={!results.rows.length}
                  onClick={() => download(results.rows, `page-${page + 1}`)}
                >
                  Export page ({results.rows.length})
                </button>
                {!active.job && (
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={!ids.length}
                    onClick={() =>
                      download(
                        results.rows.filter((r) => ids.includes(r.id)),
                        `selected-${ids.length}`,
                      )
                    }
                  >
                    Export selected ({ids.length})
                  </button>
                )}
              </div>
            </div>

            {bulkOutcome && (
              <section
                className={bulkOutcome.error ? "error-box" : "bulk-result-card"}
                role="status"
                aria-label="Last bulk action result"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>
                    {bulkOutcome.error
                      ? `${bulkOutcome.label} failed`
                      : `${bulkOutcome.label} complete`}
                  </strong>
                  <span className="text-xs text-muted">
                    {bulkOutcome.channel === "portal"
                      ? "Careers portal notice — no email sent"
                      : "Shortlist updated"}
                  </span>
                </div>
                {bulkOutcome.error ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm">{bulkOutcome.error}</p>
                    {bulkOutcome.retryCommand && (
                      <button
                        type="button"
                        className="button small secondary"
                        onClick={() =>
                          void run(bulkOutcome.retryCommand, page, active, {
                            label: bulkOutcome.label,
                            requested: bulkOutcome.requested,
                            channel: bulkOutcome.channel,
                          })
                        }
                      >
                        Retry
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-sm mt-1">
                    <strong>{bulkOutcome.updated}</strong> of{" "}
                    {bulkOutcome.requested} updated
                    {bulkOutcome.skipped > 0
                      ? ` · ${bulkOutcome.skipped} skipped (duplicates, existing applications, or ineligible)`
                      : ""}
                    .
                  </p>
                )}
              </section>
            )}

            {pendingBulk && (
              <section
                className="bulk-confirm-card"
                role="region"
                aria-label="Confirm bulk portal action"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>
                    Confirm {pendingBulk.op === "invite" ? "project invitation" : "assessment assignment"}:{" "}
                    {pendingBulk.targetLabel}
                  </strong>
                  <span className="status-badge">
                    Careers portal notice only — no email sent
                  </span>
                </div>
                <p className="text-sm text-muted mt-1">
                  {pendingBulk.ids.length} selected ·{" "}
                  {pendingBulk.recipients.filter((r) => !r.willSkipReason).length} eligible ·{" "}
                  {pendingBulk.recipients.filter((r) => Boolean(r.willSkipReason)).length} likely skipped
                </p>
                <ul className="bulk-recipient-preview mt-2">
                  {pendingBulk.recipients.map((r) => (
                    <li key={r.id}>
                      <span>
                        <strong>{r.name}</strong> ({r.email})
                      </span>
                      {r.willSkipReason ? (
                        <small className="text-muted">Will be skipped: {r.willSkipReason}</small>
                      ) : (
                        <small className="text-muted">Portal notice</small>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 mt-3">
                  <button
                    type="button"
                    className="button small"
                    onClick={() =>
                      void run(
                        {
                          op: pendingBulk.op,
                          ids: pendingBulk.ids,
                          item: pendingBulk.item,
                        },
                        page,
                        active,
                        {
                          label:
                            pendingBulk.op === "invite"
                              ? `Portal invitation (${pendingBulk.targetLabel})`
                              : `Assessment assignment (${pendingBulk.targetLabel})`,
                          requested: pendingBulk.ids.length,
                          channel: "portal",
                        },
                      )
                    }
                  >
                    Confirm &amp; post in portal
                  </button>
                  <button
                    type="button"
                    className="button small secondary"
                    onClick={() => setPendingBulk(null)}
                  >
                    Cancel
                  </button>
                </div>
              </section>
            )}

            {!active.job && results.rows.length > 0 && (
              <section className="panel">
                <label className="ac-check">
                  <input
                    type="checkbox"
                    checked={ids.length === results.rows.length}
                    onChange={(e) =>
                      select(
                        e.target.checked ? results.rows.map((r) => r.id) : [],
                      )
                    }
                  />
                  Select this page · {ids.length} selected
                </label>
                <div className="ac-grid">
                  <div>
                    <label className="field">
                      Named shortlist
                      <input
                        maxLength={80}
                        value={list}
                        list="shortlists"
                        onChange={(e) => group(e.target.value)}
                      />
                    </label>
                    <datalist id="shortlists">
                      {lists.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </datalist>
                    <div className="ac-row">
                      {[false, true].map((remove) => (
                        <button
                          key={String(remove)}
                          type="button"
                          className="button small secondary"
                          disabled={!ids.length || !list.trim()}
                          onClick={() =>
                            void run(
                              { op: "shortlist", ids, item: list, remove },
                              page,
                              active,
                              {
                                label: remove
                                  ? `Remove from "${list}"`
                                  : `Add to "${list}"`,
                                requested: ids.length,
                                channel: "shortlist",
                              },
                            )
                          }
                        >
                          {remove ? "Remove" : "Add"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="field">
                      Project invitation (portal notice)
                      <select
                        value={job}
                        onChange={(e) => choose(e.target.value)}
                      >
                        <option value="">Choose open job</option>
                        {jobs
                          .filter((j) => j.open)
                          .map((j) => (
                            <option key={j.id} value={j.id}>
                              {j.title}
                            </option>
                          ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="button small"
                      disabled={!job || !ids.length}
                      onClick={() => openBulkPreview("invite")}
                    >
                      Invite in portal
                    </button>
                  </div>
                  <div>
                    <label className="field">
                      Assessment (portal notice)
                      <select
                        value={exam}
                        onChange={(e) => test(e.target.value)}
                      >
                        <option value="">Choose assessment</option>
                        {Object.entries(examNames).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="button small"
                      disabled={!exam || !ids.length}
                      onClick={() => openBulkPreview("assessment")}
                    >
                      Assign in portal
                    </button>
                  </div>
                </div>
                <small>
                  Portal invitations and assessments appear in My expertise for
                  opted-in members with verified emails (no email is sent).
                  Existing applicants are skipped for the same job.
                </small>
              </section>
            )}
            {results.rows.map((r) => (
              <article className="panel" key={r.id}>
                <div className="ac-row ac-between">
                  <label className="ac-check">
                    {!active.job && (
                      <input
                        type="checkbox"
                        checked={ids.includes(r.id)}
                        onChange={(e) =>
                          select(
                            e.target.checked
                              ? [...ids, r.id]
                              : ids.filter((x) => x !== r.id),
                          )
                        }
                      />
                    )}
                    <strong>{r.name}</strong>
                  </label>
                  <span>{r.email}</span>
                </div>
                <p>
                  {r.hours ?? "Unspecified"} hrs/week ·{" "}
                  {r.verified ? "Verified credentials" : "Self-reported"}
                  {!r.eligible && !active.job
                    ? " · Invitations unavailable"
                    : ""}
                </p>
                {r.roles.length > 0 && <p>{r.roles.join(" · ")}</p>}
                {r.lists.length > 0 && <p>Shortlists · {r.lists.join(", ")}</p>}
                {r.assessments.length > 0 && (
                  <p>
                    Passed ·{" "}
                    {r.assessments
                      .map((a) => examNames[a as keyof typeof examNames])
                      .join(", ")}
                  </p>
                )}
                {r.invites.length > 0 && (
                  <p>
                    Invited ·{" "}
                    {jobs
                      .filter((j) => r.invites.includes(j.id))
                      .map((j) => j.title)
                      .join(", ")}
                  </p>
                )}
                <details>
                  <summary>Skills, qualifications and portfolio</summary>
                  <DetailsList details={r.details} />
                  {!active.job && r.details.values.credentials && (
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={() => {
                        if (
                          window.confirm(
                            r.verified
                              ? "Revoke this verification?"
                              : "Have you checked these credentials independently?",
                          )
                        )
                          void run(
                            {
                              op: "verify",
                              id: r.id,
                              revision: r.revision,
                              verified: !r.verified,
                            },
                            page,
                            active,
                          );
                      }}
                    >
                      {r.verified
                        ? "Revoke verification"
                        : "Verify credentials"}
                    </button>
                  )}
                </details>
                <Link
                  className="text-link"
                  href={
                    "/admin/applications?" +
                    (r.application
                      ? "id=" + encodeURIComponent(r.application)
                      : "q=" + encodeURIComponent(r.email))
                  }
                >
                  Review applications and Workzone onboarding →
                </Link>
              </article>
            ))}
            <div className="ac-row ac-between">
              <button
                type="button"
                className="button secondary"
                disabled={!page}
                onClick={() => void run(undefined, page - 1, active)}
              >
                Previous
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={(page + 1) * 40 >= results.total}
                onClick={() => void run(undefined, page + 1, active)}
              >
                Next
              </button>
            </div>
          </>
        )}
      </fieldset>
    </>
  );
}
