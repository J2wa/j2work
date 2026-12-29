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
function download(rows: Candidate[]) {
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
  link.download = "ACES-recruitment.csv";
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
  const router = useRouter();
  const filtered = jobs.filter((j) => !f.job || j.id === f.job);
  const count = (s: string) =>
    filtered.reduce((n, j) => n + (j.counts[s] || 0), 0);
  const total = filtered.reduce(
    (n, j) => n + Object.values(j.counts).reduce((a, b) => a + b, 0),
    0,
  );
  async function run(action?: Command, p = 0, filters = f) {
    wait(true);
    try {
      if (action) {
        const result = await send(action);
        toast.success(
          result.count != null
            ? result.count + " of " + ids.length + " updated"
            : "Saved",
        );
        router.refresh();
      }
      const data: Results = await send({ op: "search", filters, page: p });
      apply(filters);
      show(data);
      go(p);
      select([]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Please try again.");
    } finally {
      wait(false);
    }
  }
  const patch = (key: keyof Filters, v: string | number | boolean) =>
    set({ ...f, [key]: v });
  return (
    <>
      <p>
        Search the opted-in talent pool, or choose a job to review its submitted
        answers.{" "}
        <Link className="text-link" href="/admin/specialists">
          Quick specialist registrations →
        </Link>
      </p>
      <fieldset disabled={busy}>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <div className="ac-grid">
            <label className="field">
              Search scope
              <select
                value={f.job}
                onChange={(e) => patch("job", e.target.value)}
              >
                <option value="">Current talent pool</option>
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
                show(undefined);
                select([]);
              }}
            >
              Reset
            </button>
            <label className="field">
              Saved searches
              <select
                value=""
                onChange={(e) => {
                  const a = saved.find((s) => s.name === e.target.value);
                  if (a) {
                    set(a.filters);
                    run(undefined, 0, a.filters);
                  }
                }}
              >
                <option value="">Choose search</option>
                {saved.map((x) => (
                  <option key={x.name}>{x.name}</option>
                ))}
              </select>
            </label>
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
              onClick={() => run({ op: "save", name, filters: f })}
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
              <h2 role="status">
                {results.total} matches · Page {page + 1}
              </h2>
              <button
                className="button secondary small"
                disabled={!results.rows.length}
                onClick={() =>
                  download(
                    results.rows.filter(
                      (r) => !ids.length || ids.includes(r.id),
                    ),
                  )
                }
              >
                Export {ids.length ? "selection" : "page"} to CSV
              </button>
            </div>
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
                          className="button small secondary"
                          disabled={!ids.length || !list.trim()}
                          onClick={() =>
                            run(
                              { op: "shortlist", ids, item: list, remove },
                              page,
                              active,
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
                      Project invitation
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
                      className="button small"
                      disabled={!job || !ids.length}
                      onClick={() =>
                        run({ op: "invite", ids, item: job }, page, active)
                      }
                    >
                      Invite in portal
                    </button>
                  </div>
                  <div>
                    <label className="field">
                      Assessment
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
                      className="button small"
                      disabled={!exam || !ids.length}
                      onClick={() =>
                        run({ op: "assessment", ids, item: exam }, page, active)
                      }
                    >
                      Assign in portal
                    </button>
                  </div>
                </div>
                <small>
                  Invitations and assessments appear in My expertise for
                  opted-in members with verified emails. Existing applicants are
                  skipped for the same job.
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
                      className="button secondary small"
                      onClick={() => {
                        if (
                          window.confirm(
                            r.verified
                              ? "Revoke this verification?"
                              : "Have you checked these credentials independently?",
                          )
                        )
                          run(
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
                className="button secondary"
                disabled={!page}
                onClick={() => run(undefined, page - 1, active)}
              >
                Previous
              </button>
              <button
                className="button secondary"
                disabled={(page + 1) * 40 >= results.total}
                onClick={() => run(undefined, page + 1, active)}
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
