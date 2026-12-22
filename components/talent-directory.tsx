"use client";
import { useEffect, useState, type ReactNode } from "react";
import { BenchContacts } from "./bench-contacts";
import { ContactRound, Users, CircleCheck, Clock3, Mail, RefreshCw } from "lucide-react";
import { noticeTitle, noticeBody } from "@/lib/talent-notice";
import styles from "./talent-directory.module.css";

const tabs = [
  { id:"all", label:"All Applicants", icon: Users },
  { id:"contacts", label:"Recruiter contacts", icon: ContactRound },
  { id:"available", label:"Available Talent", icon: CircleCheck },
  { id:"pending", label:"Pending Activation", icon: Clock3 },
] as const;
type Tab = typeof tabs[number]["id"];
const labels: Record<string,string> = {
  ready:"Availability confirmed", verify:"Verify email", consent:"Opt-in needed",
  renew:"Renew consent", confirm:"Confirm availability", expired:"Confirmation expired",
  hours:"No weekly hours", details:"Complete profile", withdrawn:"Withdrawn",
  blocked:"Account blocked", review:"Identity review",
};
type Person = { id:string; name:string; email:string; applications:number; job:string;
  reason:string; canInvite:boolean; recent:boolean };
type Page = { contacts:number; rows:Person[]; total:number; pending:number; ready:number };
type Preview = { recipients:{channel:"email"|"portal";id:string;name:string;email:string}[]; skipped:number; preview:string;
  subject:string; body:string; enabled:boolean };
type Result = {posted:number;sent:number; skipped:number; failed:number; uncertain:number};

async function request<T>(body:object, signal?:AbortSignal):Promise<T> {
  const response=await fetch("/api/workforce",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal,
    cache:"no-store",
  });
  if(!response.ok) throw new Error("Unable to complete this request. Refresh the directory and check access.");
  return response.json();
}

export function TalentDirectory({children}:{children:ReactNode}) {
  const [tab,setTab]=useState<Tab>("all");
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(0);
  const [version,refresh]=useState(0);
  const [data,setData]=useState<Page>();
  const [contactCount,setContactCount]=useState<number>();
  const [selected,select]=useState<string[]>([]);
  const [preview,review]=useState<Preview>();
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{
    if(tab==="available"||tab==="contacts") return;
    const controller=new AbortController();
    const timeout=setTimeout(()=>{
      request<Page>({op:"directory",pending:tab==="pending",page,search:search.trim()},controller.signal)
        .then(next=>{if(!controller.signal.aborted) {setData(next);setContactCount(next.contacts);}})
        .catch(()=>{if(!controller.signal.aborted) setError("Directory unavailable. Please refresh.");});
    },search?250:0);
    return ()=>{clearTimeout(timeout);controller.abort();};
  },[page,search,tab,version]);

  function clear() {
    setData(undefined); select([]); review(undefined); setError(""); setNotice("");
  }
  function reset(next:Tab) {
    clear(); setTab(next); setSearch(""); setPage(0); refresh(n=>n+1);
  }
  const eligible=data?.rows.filter(r=>r.canInvite).map(r=>r.id)??[];
  const total=data ? (tab==="all"?data.total:data.pending) : 0;
  async function invite() {
    if (busy || !selected.length) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if(!preview) {
        review(await request<Preview>({op:"previewInvites",ids:selected}));
      } else {
        const r=await request<Result>({op:"sendInvites",ids:preview.recipients.map(r=>r.id),batch:crypto.randomUUID(),
          preview:preview.preview,confirmed:true});
        clear(); refresh(v=>v+1);
        setNotice([r.posted+" posted in Careers",r.sent+" emailed",(r.skipped+preview.skipped)+" skipped",r.failed+" failed",
          r.uncertain+" awaiting delivery confirmation"].join(" · "));
      }
    } catch {
      setError(preview ? "Delivery could not be confirmed. Refresh and check recent invitations before retrying." :
        "Cannot load the invitation preview. Refresh and try again.");
      review(undefined);
    } finally {setBusy(false);}
  }
  return <div className={styles.root}>
    <nav className={styles.tabs} aria-label="Talent views">
      {tabs.map(({id,label,icon:Icon})=><button type="button" key={id} disabled={busy}
        aria-pressed={tab===id} onClick={()=>reset(id)}>
        <Icon size={18} aria-hidden="true"/>{label}{id==="contacts"&&contactCount!==undefined?" ("+contactCount+")":""}
      </button>)}
    </nav>
    {tab==="contacts" ? <BenchContacts request={request} onCount={setContactCount} busy={busy} setBusy={setBusy}/> : tab==="available" ? <>
      <p className={styles.note}>Search confirmed profiles for hours still available after Workzone commitments. Leave all fields blank to see everyone with capacity.</p>
      {children}
    </> : <>
      <div className={styles.toolbar}>
        <label className="field">
          <span>Search {tab==="all"?"applicants":"pending profiles"}</span>
          <input type="search" value={search} maxLength={120} disabled={busy||!!preview}
            placeholder="Name, email or latest role" onChange={e=>{
              clear();setPage(0);setSearch(e.target.value);
            }}/>
        </label>
        <button className="button secondary" disabled={busy||!!preview} onClick={()=>{clear();refresh(v=>v+1);}}>
          <RefreshCw size={16} aria-hidden="true"/> Refresh
        </button>
        <button className="button" disabled={busy||!selected.length||!!preview} onClick={()=>void invite()}>
          <Mail size={16} aria-hidden="true"/> Review invitations ({selected.length})
        </button>
      </div>
      {error && <p role="alert" className="error-box">{error}</p>}
      {notice && <p role="status" className={styles.summary}>{notice}</p>}
      {preview && <section className={styles.preview} aria-label="Invitation preview">
        <h2>Review invitations</h2>
        <p>Review each delivery method. Portal notices appear only when the recipient signs in and expire after 30 days. {preview.skipped} skipped after eligibility checks.</p>
        <ul>{preview.recipients.map(r=><li key={r.email}>{r.name} · {r.email} · <b>{r.channel==="portal"?"Careers portal only":"Individual email"}</b></li>)}</ul>
        {preview.recipients.some(r=>r.channel==="portal") && <>
          <strong>Careers portal · {noticeTitle}</strong>
          <p>{noticeBody}</p>
        </>}
        {preview.recipients.some(r=>r.channel==="email") && <>
        <strong>Email · {preview.subject}</strong>
        <p style={{whiteSpace:"pre-line"}}>{preview.body}</p></>}
        {!preview.enabled && <p role="alert">Live delivery is disabled.</p>}
        <div className={styles.controls}>
          <button className="button secondary" disabled={busy} onClick={()=>review(undefined)}>Cancel</button>
          <button className="button" disabled={busy||!preview.enabled||!preview.recipients.length}
            onClick={()=>void invite()}>{busy?"Sending…":"Send "+preview.recipients.length+" invitation"+(preview.recipients.length===1?"":"s")}</button>
        </div>
      </section>}
      {!data && !error && <p role="status">Loading Careers applicants…</p>}
      {data && <>
        <div className={styles.summary}>
          <span><b>{data.total}</b> applicants</span><span><b>{data.ready}</b> confirmed</span>
          <span><b>{data.pending}</b> pending activation</span>
        </div>
        <p className={styles.note}>One row per Careers account. Select up to 20 per page. People renewing consent receive a notice inside Careers only. Email requires current consent. Invitations have a seven-day cooldown.</p>
        <details className={styles.share}>
          <summary>Share the opt-in link</summary>
          <p>Applicants can sign in, verify their email and confirm their own availability using this link. Sharing it gives no recruiter permissions.</p>
          <div className={styles.shareLink}>
            <code>https://careers.acesintelligence.xyz/talent</code>
            <button type="button" className="button secondary small" onClick={async()=>{
              try {
                await navigator.clipboard.writeText("https://careers.acesintelligence.xyz/talent");
                setNotice("Opt-in link copied.");
              } catch { setNotice("Select and copy the link shown below."); }
            }}>Copy link</button>
          </div>
        </details>
        <div className={styles.table}>
          <label className={styles.selectAll}>
            <input type="checkbox" disabled={!eligible.length||busy||!!preview}
              checked={!!eligible.length&&eligible.length===selected.length}
              onChange={e=>select(e.target.checked?eligible:[])}/>
            Select eligible on this page ({eligible.length})
          </label>
          {!data.rows.length && <p className={styles.empty}>{search?"No matching applicants.":tab==="pending"?"No applicants awaiting activation.":"No Careers applicants yet."}</p>}
          {data.rows.map(r=><div key={r.id} className={styles.row}>
            <input aria-label={"Select "+r.name+" "+r.email} type="checkbox" checked={selected.includes(r.id)}
              disabled={busy||!!preview||!r.canInvite} onChange={e=>select(e.target.checked?[...selected,r.id]:selected.filter(i=>i!==r.id))}/>
            <div><strong>{r.name}</strong><small>{r.email}</small></div>
            <div>{r.job||"Careers profile"}<small>{r.applications} application{r.applications===1?"":"s"}</small></div>
            <div><span className={styles.badge} data-ready={r.reason==="ready"}>{labels[r.reason]||"Review"}</span>
              {r.canInvite && <small>{r.reason==="renew"?"Portal invitation":"Email invitation"}</small>}
              {r.recent && <small>Recently invited</small>}</div>
          </div>)}
        </div>
        <div className={styles.controls}>
          <button className="button secondary small" disabled={busy||!!preview||!page}
            onClick={()=>{clear();setPage(page-1);}}>Previous</button>
          <span>Page {page+1} of {Math.max(1,Math.ceil(total/20))}</span>
          <button className="button secondary small" disabled={busy||!!preview||(page+1)*20>=total}
            onClick={()=>{clear();setPage(page+1);}}>Next</button>
        </div>
      </>}
    </>}
  </div>;
}
