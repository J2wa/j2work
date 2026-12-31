import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireApplicant } from "@/lib/auth";
import { db } from "@/lib/db";
import { jobs, applications } from "@/lib/db/schema";
import { recommendations, talentCard } from "@/lib/talent-card";
import { examNames, pathKeys, pathways } from "@/lib/intake";
import { IntakeWizard } from "@/components/intake-wizard";
import { DetailsList } from "@/components/intake-fields";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ paths?: string; edit?: string; saved?: string }>;
}) {
  const { id } = await requireApplicant(false);
  const params = await searchParams;
  const [card, roles, submitted] = await Promise.all([
    talentCard(id),
    db()
      .select({
        id: jobs.id,
        title: jobs.title,
        roleType: jobs.roleType,
        department: jobs.department,
        intakeForm: jobs.intakeForm,
      })
      .from(jobs)
      .where(eq(jobs.isActive, true)),
    db()
      .select({ id: applications.jobId })
      .from(applications)
      .where(eq(applications.applicantId, id)),
  ]);
  if (!card) return notFound();
  const matches = recommendations(
    card,
    roles,
    submitted.map((r) => r.id),
  );
  const invitations = matches.filter((m) => m.invited);
  const suggested = matches.filter((m) => !m.invited);
  const paths = pathKeys.filter(
    (p) =>
      String(params.paths || "")
        .split(",")
        .includes(p) || card.roles.includes(pathways[p][0]),
  );
  const edit = params.edit || !card.revision;

  return (
    <div className="ac-page ac-intake">
      <span className="eyebrow">Profile</span>
      <h1>My expertise</h1>
      <a className="text-link" href="/careers/languages">Manage language skills and verification →</a>

      <div className="panel talent-consent-strip" role="status">
        <div>
          <strong>
            Talent-pool matching is {card.consent ? "on" : "off"}
          </strong>
          <p className="text-sm text-muted m-0">
            Saving your expertise alone leaves this matching setting unchanged.
          </p>
        </div>
        <Link
          className="button secondary small"
          href="/careers/profile#talent-pool-consent"
        >
          {card.consent ? "Manage matching" : "Turn on matching"}
        </Link>
      </div>

      {params.saved && (
        <p role="status" className="text-success font-semibold">
          Your expertise is saved.{" "}
          {card.consent
            ? "Talent matching is currently on."
            : "Your talent-pool matching setting remains off."}
        </p>
      )}

      {(!edit || card.assessments.length > 0 || invitations.length > 0) && (
        <section className="panel">
          {invitations.length > 0 && (
            <>
              <h2>Recruiter invitations</h2>
              {invitations.map((m) => (
                <Link
                  className="ac-match"
                  href={"/careers/jobs/" + m.id}
                  key={m.id}
                >
                  <b>{m.title} →</b>
                  <small>{m.reason}</small>
                </Link>
              ))}
            </>
          )}

          <h2 className={invitations.length > 0 ? "mt-5" : undefined}>
            Recommended projects
          </h2>
          {suggested.map((m) => (
            <Link
              className="ac-match"
              href={"/careers/jobs/" + m.id}
              key={m.id}
            >
              <b>{m.title} →</b>
              <small>{m.reason}</small>
            </Link>
          ))}
          {!suggested.length && (
            <p>
              No matching openings right now.{" "}
              <Link className="text-link" href="/careers">
                Browse all roles
              </Link>
            </p>
          )}

          <h3>Assessments</h3>
          {card.assessments.map((a) => (
            <p key={a}>
              Requested ·{" "}
              <Link className="text-link" href={"/calibration?domain=" + a}>
                {examNames[a]} →
              </Link>
            </p>
          ))}
          {card.passed.map((a) => (
            <p key={a}>Passed · {examNames[a]}</p>
          ))}
          <Link className="text-link" href="/calibration">
            Open assessments or view results →
          </Link>
        </section>
      )}

      {edit ? (
        <IntakeWizard
          key={card.revision}
          id={id}
          card={card}
          initialPaths={paths}
        />
      ) : (
        <section className="panel">
          <div className="ac-row ac-between">
            <h2>Experience and skills</h2>
            <Link className="button small" href="/careers/expertise?edit=1">
              Edit expertise
            </Link>
          </div>
          <DetailsList details={card.details} />
          {card.verified && <p>Credentials verified by recruitment</p>}
        </section>
      )}
      <Link className="text-link" href="/careers/profile">
        Back to Profile (contact details, résumé &amp; matching settings) →
      </Link>
    </div>
  );
}
