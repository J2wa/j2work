import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { eq } from "drizzle-orm";
import { Footer, PublicHeader } from "@/components/brand";
import { SessionRefresh } from "@/components/session-refresh";
import { TalentPoolEntry } from "@/components/talent-pool-entry";
import { getSession } from "@/lib/auth";
import { resolveConsentState } from "@/lib/consent";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";

export const metadata = {
  title: "Talent pool",
  description:
    "Join the ACES Talent Pool with a full applicant profile or submit a quick specialist registration for future AI projects.",
  alternates: { canonical: "/talent-pool" },
};
export const dynamic = "force-dynamic";

export default async function TalentPoolPage() {
  const session = process.env.TURSO_DATABASE_URL ? await getSession() : null;
  const fresh = session
    ? await db().query.user.findFirst({ where: eq(user.id, session.user.id) })
    : null;
  const consent = fresh ? resolveConsentState(fresh) : null;

  return (
    <>
      {session && <SessionRefresh />}
      <PublicHeader accountRole={session?.user.role} />
      <main id="main" className="shell portal-main max-w-[920px]">
        <div className="portal-welcome">
          <div>
            <span className="eyebrow">Talent pool</span>
            <h1>Join the ACES Talent Pool</h1>
            <p className="max-w-[64ch]">
              Share your skills, languages, or domain expertise so recruitment
              can invite you to upcoming AI evaluation, voice, data, and
              specialist projects.
            </p>
          </div>
          <Link href="/careers" className="button secondary">
            Browse open roles
          </Link>
        </div>

        {session && consent ? (
          <div className="panel grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2>Your talent-pool matching setting</h2>
                <p className="mt-1 text-muted">
                  Saving your expertise alone leaves this matching setting
                  unchanged.
                </p>
              </div>
              <span
                className="status-badge"
                data-status={
                  consent.state === "opted_in"
                    ? "shortlisted"
                    : consent.state === "withdrawn"
                      ? "not_selected"
                      : "submitted"
                }
              >
                {consent.state === "opted_in"
                  ? "Matching on"
                  : consent.state === "withdrawn"
                    ? "Withdrawn"
                    : "Matching off"}
              </span>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/careers/profile#talent-pool-consent"
                className="button"
              >
                Manage matching preference
              </Link>
              <Link href="/careers/expertise" className="button secondary">
                Update expertise &amp; skills{" "}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="panel">
            <TalentPoolEntry />
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
