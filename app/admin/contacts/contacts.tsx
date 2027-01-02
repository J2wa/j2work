"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { parseContacts, type Contact } from "@/lib/recruiter-contacts";
import { ReviewExistingAccountModal } from "@/components/review-existing-account-modal";
import {
  WorkzoneStatusBadge,
  WorkzoneStatusFilterBar,
  fetchWorkzoneAccountStatusesClient,
} from "@/components/workzone-account-ui";
import {
  countWorkzoneStatuses,
  selectOnboardableWithoutAccount,
  type WorkzoneAccountDetectionItem,
  type WorkzoneAccountStatus,
} from "@/lib/workzone-account-status-shared";

type Save = (previous: string, data: FormData) => Promise<string>;
const example = JSON.stringify([{
  name: "Sample Candidate", email: "candidate@example.org", role: "Video editor",
  domain: "Video", source: "Email", status: "", info: { Skills: "Editing" }, docs: [], check: ""
}], null, 2);

export function Contacts({
  rows,
  save,
  workzoneDetectionEnabled = false,
  initialWorkzoneDetection = {},
  initialWorkzoneCheckedAt = null,
}: {
  rows: Contact[];
  save: Save;
  workzoneDetectionEnabled?: boolean;
  initialWorkzoneDetection?: Record<string, WorkzoneAccountDetectionItem>;
  initialWorkzoneCheckedAt?: string | null;
}) {
  const [message, action, pending] = useActionState(save, "");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [review, setReview] = useState(false);
  const [preview, setPreview] = useState("");
  const [valid, setValid] = useState(false);
  const [detectionByKey, setDetectionByKey] = useState<
    Record<string, WorkzoneAccountDetectionItem>
  >(initialWorkzoneDetection);
  const detectionByKeyRef = useRef(detectionByKey);
  useEffect(() => {
    detectionByKeyRef.current = detectionByKey;
  }, [detectionByKey]);
  const [wzChecking, setWzChecking] = useState(false);
  const [wzRefreshingKeys, setWzRefreshingKeys] = useState<Record<string, boolean>>({});
  const [wzLookupAvailable, setWzLookupAvailable] = useState(true);
  const [wzLookupError, setWzLookupError] = useState<string | undefined>();
  const [wzCheckedAt, setWzCheckedAt] = useState<string | null>(
    initialWorkzoneCheckedAt,
  );
  const [wzFilter, setWzFilter] = useState<"all" | WorkzoneAccountStatus>("all");
  const [selectedNoAccount, setSelectedNoAccount] = useState<string[]>([]);
  const [reviewItem, setReviewItem] = useState<WorkzoneAccountDetectionItem | null>(null);

  const runWorkzoneCheck = useCallback(
    async (mode: "auto" | "manual" | "batch", targetRows: Contact[]) => {
      if (!workzoneDetectionEnabled || !targetRows.length) return;
      if (mode === "manual" && targetRows.length === 1) {
        setWzRefreshingKeys((prev) => ({ ...prev, [targetRows[0].email]: true }));
      } else {
        setWzChecking(true);
      }
      try {
        const res = await fetchWorkzoneAccountStatusesClient({
          source: "recruiter_contacts",
          mode,
          targets: targetRows.map((r) => ({ key: r.email, email: r.email })),
        });
        setDetectionByKey((prev) => {
          const next = { ...prev };
          for (const item of res.items) next[item.key] = item;
          detectionByKeyRef.current = next;
          return next;
        });
        setWzLookupAvailable(res.lookupAvailable);
        setWzLookupError(res.error);
        setWzCheckedAt(res.checkedAt);
        if (mode !== "manual") {
          setSelectedNoAccount((prev) =>
            prev.filter((email) => {
              const found = res.items.find((i) => i.key === email);
              return found ? found.status === "no_existing_account" && found.canOnboardNew : true;
            }),
          );
        }
      } finally {
        if (mode === "manual" && targetRows.length === 1) {
          setWzRefreshingKeys((prev) => {
            const next = { ...prev };
            delete next[targetRows[0].email];
            return next;
          });
        } else {
          setWzChecking(false);
        }
      }
    },
    [workzoneDetectionEnabled],
  );

  useEffect(() => {
    if (!workzoneDetectionEnabled || !rows.length) return;
    const uncheckedRows = rows.filter((r) => !detectionByKeyRef.current[r.email]);
    if (!uncheckedRows.length) return;
    const timer = window.setTimeout(() => {
      void runWorkzoneCheck("auto", uncheckedRows);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [workzoneDetectionEnabled, rows, runWorkzoneCheck]);

  const baseFiltered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!source || r.source.includes(source)) &&
          (!review || r.check) &&
          [r.name, r.email, r.role, r.domain, ...Object.values(r.info)]
            .join(" ")
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
      ),
    [rows, source, review, search],
  );

  const detectionItems = useMemo(
    () =>
      baseFiltered
        .map((r) => detectionByKey[r.email])
        .filter((v): v is WorkzoneAccountDetectionItem => Boolean(v)),
    [baseFiltered, detectionByKey],
  );

  const wzCounts = useMemo(() => countWorkzoneStatuses(detectionItems), [detectionItems]);

  const filtered = useMemo(() => {
    if (!workzoneDetectionEnabled || wzFilter === "all") return baseFiltered;
    return baseFiltered.filter((r) => detectionByKey[r.email]?.status === wzFilter);
  }, [baseFiltered, workzoneDetectionEnabled, wzFilter, detectionByKey]);

  const noAccountEmails = useMemo(() => {
    if (!workzoneDetectionEnabled || !wzLookupAvailable) return [];
    const safeKeys = new Set(selectOnboardableWithoutAccount(detectionItems).map((i) => i.key));
    return baseFiltered.filter((r) => safeKeys.has(r.email)).map((r) => r.email);
  }, [baseFiltered, workzoneDetectionEnabled, wzLookupAvailable, detectionItems]);

  function validate(value: string) {
    setValid(false);
    if (!value.trim()) { setPreview(""); return; }
    try {
      const data = parseContacts(value);
      const known = new Set(rows.map(r => r.email));
      setPreview(data.length + " valid contacts · " + data.filter(r => known.has(r.email)).length + " already listed here");
      setValid(true);
    } catch {
      setPreview("Enter 1–100 valid records with distinct email addresses.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[var(--primary-ink)]">Recruitment · Private</p>
          <h1 className="text-3xl font-semibold tracking-tight">Recruiter contacts</h1>
        </div>
        <Link className="button secondary small" href="/talent">Careers accounts</Link>
      </div>
      <p>These contacts are visible only to authorized recruiters. A contact leaves this list when the email matches a Careers account. Source availability does not establish consent or employment.</p>
      <details className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
        <summary className="cursor-pointer font-semibold text-[var(--primary-ink)]">Import contacts</summary>
        <form action={action} onReset={() => validate("")} className="mt-4 grid gap-3">
          <p>Paste a JSON array of up to 100 contacts. Use Leads, Email or Leads + Email for the source. Existing addresses are skipped. No invitations, logins or applications will be created.</p>
          <details><summary className="cursor-pointer">Example format</summary>
            <pre className="overflow-auto rounded-lg bg-[var(--surface)] border border-[var(--line)] p-3 text-xs text-[var(--ink)]">{example}</pre>
          </details>
          <label className="grid gap-2 font-medium">Contact records
            <textarea name="records" className="w-full rounded-lg border border-[var(--line-strong)] bg-[var(--paper)] text-[var(--ink)] p-3 font-mono text-sm" rows={6}
              required autoComplete="off" maxLength={250000} spellCheck={false}
              onChange={e => validate(e.currentTarget.value)} />
          </label>
          <p aria-live="polite">{preview}</p>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="confirmed" value="yes" required />
            I confirm these contacts are for private recruitment use.
          </label>
          <button type="submit" disabled={!valid || pending} className="button w-fit disabled:opacity-50">
            {pending ? "Saving…" : "Save private contacts"}
          </button>
        </form>
      </details>
      {message && <p role="status" className="rounded-xl border border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--ink)] p-4 font-medium">{message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <input className="min-w-0 grow rounded-lg border border-[var(--line-strong)] bg-[var(--paper)] text-[var(--ink)] p-3" type="search"
          aria-label="Search contacts" placeholder="Search name, email, role or skills"
          value={search} onChange={e => { setSearch(e.target.value); setSelectedNoAccount([]); }} />
        <select className="rounded-lg border border-[var(--line-strong)] bg-[var(--paper)] text-[var(--ink)] p-3" aria-label="Source"
          value={source} onChange={e => { setSource(e.target.value); setSelectedNoAccount([]); }}>
          <option value="">All sources</option><option>Leads</option><option>Email</option>
        </select>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={review} onChange={e => setReview(e.target.checked)} />
          Needs review
        </label>
      </div>
      {workzoneDetectionEnabled && (
        <WorkzoneStatusFilterBar
          counts={wzCounts}
          activeFilter={wzFilter}
          onFilterChange={(next) => { setWzFilter(next); setSelectedNoAccount([]); }}
          checking={wzChecking}
          lookupAvailable={wzLookupAvailable}
          lookupError={wzLookupError}
          checkedAt={wzCheckedAt}
          onBatchRefresh={() => void runWorkzoneCheck("batch", baseFiltered)}
          noAccountCount={noAccountEmails.length}
          selectedCount={selectedNoAccount.length}
          onSelectNoAccount={() => setSelectedNoAccount(noAccountEmails)}
          onClearSelection={() => setSelectedNoAccount([])}
          selectButtonLabel={`Select contacts without existing account (${noAccountEmails.length})`}
        />
      )}
      <p aria-live="polite" className="text-sm font-medium">{filtered.length} of {rows.length} contacts</p>
      {workzoneDetectionEnabled && selectedNoAccount.length > 0 && (
        <p role="status" className="wz-notice-box">
          {selectedNoAccount.length} contact{selectedNoAccount.length === 1 ? "" : "s"} selected with no existing Workzone account. Invite them from{" "}
          <Link href="/talent" className="underline font-semibold">Talent Bench → Recruiter contacts</Link> to let them create a Careers profile before onboarding.
        </p>
      )}
      <div className="admin-table">
        <table>
          <caption className="sr-only">Private recruiter contacts</caption>
          <thead>
            <tr>
              {workzoneDetectionEnabled && <th scope="col" className="wz-check-col">Select</th>}
              <th scope="col">Contact</th>
              <th scope="col">Role / Source</th>
              {workzoneDetectionEnabled && <th scope="col">Workzone Account</th>}
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            {!filtered.length && (
              <tr>
                <td colSpan={workzoneDetectionEnabled ? 5 : 3}>
                  No matching contacts.
                </td>
              </tr>
            )}
            {filtered.map((row) => {
              const detection = detectionByKey[row.email];
              const canSelect =
                workzoneDetectionEnabled &&
                wzLookupAvailable &&
                detection?.status === "no_existing_account" &&
                detection.canOnboardNew;
              const isSelected = selectedNoAccount.includes(row.email);
              return (
                <tr key={row.email}>
                  {workzoneDetectionEnabled && (
                    <td data-label="Select" className="wz-check-col">
                      <input
                        type="checkbox"
                        className="wz-row-checkbox"
                        aria-label={`Select ${row.name} (${row.email})`}
                        checked={isSelected}
                        disabled={!canSelect || wzChecking}
                        onChange={(e) =>
                          setSelectedNoAccount((prev) =>
                            e.target.checked
                              ? [...new Set([...prev, row.email])]
                              : prev.filter((em) => em !== row.email),
                          )
                        }
                      />
                    </td>
                  )}
                  <td data-label="Contact">
                    <strong>{row.name}</strong>
                    <span>{row.email}</span>
                  </td>
                  <td data-label="Role / Source">
                    <strong>{row.role}</strong>
                    <span>
                      {row.source}
                      {row.status ? ` · ${row.status} in Leads` : ""}
                      {row.check ? " · Needs review" : ""}
                    </span>
                    {row.domain && <span className="text-xs text-muted">{row.domain}</span>}
                  </td>
                  {workzoneDetectionEnabled && (
                    <td data-label="Workzone Account">
                      <WorkzoneStatusBadge
                        item={detection}
                        loading={wzChecking}
                        refreshing={Boolean(wzRefreshingKeys[row.email])}
                        onRefresh={() => void runWorkzoneCheck("manual", [row])}
                        onReviewExisting={(item) => setReviewItem(item)}
                      />
                    </td>
                  )}
                  <td data-label="Details">
                    <details className="[overflow-wrap:anywhere]">
                      <summary className="cursor-pointer text-sm font-medium text-[var(--primary-ink)]">
                        View contact details
                      </summary>
                      {row.check && (
                        <p className="mt-2 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3 text-sm text-[var(--ink)]">
                          {row.check}
                        </p>
                      )}
                      <dl className="mt-3 grid gap-3 text-sm md:grid-cols-2">
                        {Object.entries(row.info).map(([label, value]) => (
                          <div key={label}>
                            <dt className="font-semibold">{label}</dt>
                            <dd className="whitespace-pre-line">{value}</dd>
                          </div>
                        ))}
                      </dl>
                      {row.docs.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-4">
                          {row.docs.map(([label, url], i) => (
                            <a
                              key={i}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-[var(--primary-ink)] underline"
                            >
                              {label}
                            </a>
                          ))}
                        </div>
                      )}
                    </details>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {reviewItem && (
        <ReviewExistingAccountModal
          item={reviewItem}
          onClose={() => setReviewItem(null)}
          onUpdated={async () => {
            const target = rows.find((r) => r.email === reviewItem.key);
            if (target) await runWorkzoneCheck("manual", [target]);
          }}
        />
      )}
    </div>
  );
}
