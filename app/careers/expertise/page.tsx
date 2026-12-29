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
  const paths = pathKeys.filter(
    (p) =>
      String(params.paths || "")
        .split(",")
        .includes(p) || card.roles.includes(pathways[p][0]),
  );
  const edit = params.edit || !card.revision;
  return (
    <div className="ac-page ac-intake">
      <span className="eyebrow">Applicant portal</span>
      <h1>My expertise</h1>
      {params.saved && (
        <p role="status">
          Your expertise is saved.{" "}
          {card.consent
            ? "Talent matching is enabled."
            : "You can opt in to the talent pool in My profile."}
        </p>
      )}
      {(!edit ||
        card.assessments.length > 0 ||
        matches.some((r) => r.invited)) && (
        <section className="panel">
          <h2>Invitations and recommended projects</h2>
          {matches.map((m) => (
            <Link
              className="ac-match"
              href={"/careers/jobs/" + m.id}
              key={m.id}
            >
              <b>{m.title} →</b>
              <small>{m.reason}</small>
            </Link>
          ))}
          {!matches.length && (
            <p>
              No matching openings yet.{" "}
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
            Take a calibration or view results →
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
        Contact details, résumé and talent pool settings →
      </Link>
    </div>
  );
}
