"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { parseContacts, type Contact } from "@/lib/recruiter-contacts";

type Save = (previous: string, data: FormData) => Promise<string>;
const example = JSON.stringify([{
  name: "Sample Candidate", email: "candidate@example.org", role: "Video editor",
  domain: "Video", source: "Email", status: "", info: { Skills: "Editing" }, docs: [], check: ""
}], null, 2);

export function Contacts({ rows, save }: { rows: Contact[]; save: Save }) {
  const [message, action, pending] = useActionState(save, "");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [review, setReview] = useState(false);
  const [preview, setPreview] = useState("");
  const [valid, setValid] = useState(false);
  const filtered = rows.filter(r =>
    (!source || r.source.includes(source)) && (!review || r.check) &&
    [r.name, r.email, r.role, r.domain, ...Object.values(r.info)].join(" ").toLowerCase().includes(search.trim().toLowerCase())
  );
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
          <p className="text-sm font-semibold text-blue-700">Recruitment · Private</p>
          <h1 className="text-3xl font-semibold tracking-tight">Recruiter contacts</h1>
        </div>
        <Link className="button secondary small" href="/talent">Careers accounts</Link>
      </div>
      <p>These contacts are visible only to authorized recruiters. A contact leaves this list when the email matches a Careers account. Source availability does not establish consent or employment.</p>
      <details className="rounded-xl border border-slate-200 bg-white p-4">
        <summary className="cursor-pointer font-semibold text-blue-800">Import contacts</summary>
        <form action={action} onReset={() => validate("")} className="mt-4 grid gap-3">
          <p>Paste a JSON array of up to 100 contacts. Use Leads, Email or Leads + Email for the source. Existing addresses are skipped. No invitations, logins or applications will be created.</p>
          <details><summary className="cursor-pointer">Example format</summary>
            <pre className="overflow-auto rounded-lg bg-slate-50 p-3 text-xs">{example}</pre>
          </details>
          <label className="grid gap-2 font-medium">Contact records
            <textarea name="records" className="w-full rounded-lg border border-slate-300 p-3 font-mono text-sm" rows={6}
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
      {message && <p role="status" className="rounded-xl bg-blue-50 p-4 font-medium">{message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <input className="min-w-0 grow rounded-lg border border-slate-300 bg-white p-3" type="search"
          aria-label="Search contacts" placeholder="Search name, email, role or skills"
          value={search} onChange={e => setSearch(e.target.value)} />
        <select className="rounded-lg border border-slate-300 bg-white p-3" aria-label="Source"
          value={source} onChange={e => setSource(e.target.value)}>
          <option value="">All sources</option><option>Leads</option><option>Email</option>
        </select>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={review} onChange={e => setReview(e.target.checked)} />
          Needs review
        </label>
      </div>
      <p aria-live="polite" className="text-sm font-medium">{filtered.length} of {rows.length} contacts</p>
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {!filtered.length && <p className="p-5">No matching contacts.</p>}
        {filtered.map(row => (
          <details key={row.email} className="group p-4 [overflow-wrap:anywhere]">
            <summary className="cursor-pointer">
              <strong>{row.name}</strong> · {row.role}
              <span className="mt-1 block text-sm text-slate-600">{row.email} · {row.source}
                {row.status && " · " + row.status + " in Leads"}{row.check && " · Needs review"}
              </span>
            </summary>
            {row.check && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-amber-900">{row.check}</p>}
            <dl className="mt-4 grid gap-4 text-sm md:grid-cols-2">
              {row.domain && <div><dt className="font-semibold">Domain</dt><dd>{row.domain}</dd></div>}
              {Object.entries(row.info).map(([label, value]) => (
                <div key={label}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-line">{value}</dd></div>
              ))}
            </dl>
            <div className="mt-3 flex flex-wrap gap-4">
              {row.docs.map(([label, url], i) => (
                <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-700 underline">{label}</a>
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
