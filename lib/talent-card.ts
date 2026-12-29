import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { user, calibrationAttempts } from "./db/schema";
import { parseStringListJson, resolveConsentState } from "./consent";
import {
  detailsSchema,
  type FormSpec,
  type Details,
  expired,
  examNames,
  pathways,
  splitTags,
} from "./intake";
import { parseInterestedRoles } from "./role-catalog";
export async function talentCard(id: string) {
  const [person, card, attempts, actions] = await Promise.all([
    db().query.user.findFirst({
      where: and(eq(user.id, id), eq(user.banned, false)),
    }),
    db().$client.execute({
      sql: "SELECT details,revision,verified_at FROM talent_cards WHERE applicant=?",
      args: [id],
    }),
    db()
      .selectDistinct({ domain: calibrationAttempts.domain })
      .from(calibrationAttempts)
      .where(
        and(
          eq(calibrationAttempts.applicantId, id),
          eq(calibrationAttempts.status, "passed"),
        ),
      ),
    db().$client.execute({
      sql: "SELECT kind,item,created FROM recruitment_actions WHERE applicant=? AND kind!='shortlist' AND created>coalesce((SELECT max(decided_at) FROM applicant_consent_events WHERE applicant_id=? AND decision='withdrawn'),0)",
      args: [id, id],
    }),
  ]);
  if (!person) return null;
  const row = card.rows[0];
  const details: Details = row
    ? detailsSchema.parse(JSON.parse(String(row.details)))
    : { paths: [], values: {} };
  Object.assign(details.values, {
    skills: parseStringListJson(person.skillsJson).join(", "),
    languages: parseStringListJson(person.languagesJson).join(", "),
    hours: person.availableHoursPerWeek?.toString() ?? "",
    timezone: person.timeZone || "",
  });
  const consent = resolveConsentState(person);
  const visible = consent.current ? actions.rows : [];
  const passed = attempts.map((a) => a.domain);
  const assessments = visible.flatMap((a) =>
    a.kind === "assessment" &&
    Object.hasOwn(examNames, String(a.item)) &&
    !passed.some((p) => p === a.item)
      ? [String(a.item) as keyof typeof examNames]
      : [],
  );
  return {
    details,
    sequence: person.eligibilitySequence,
    passed,
    assessments,
    roles: parseInterestedRoles(person.interestedRoles),
    revision: String(row?.revision ?? ""),
    verified: !!row?.verified_at,
    consent: consent.current,
    invited: visible
      .filter((a) => a.kind === "invite")
      .map((a) => String(a.item)),
    name: person.name,
    email: person.email,
    resume: person.resumeUrl ? person.resumeName || "Saved resume" : null,
  };
}
export function recommendations(
  card: NonNullable<Awaited<ReturnType<typeof talentCard>>>,
  jobs: {
    id: string;
    title: string;
    department: string;
    roleType: string;
    intakeForm: FormSpec | null;
  }[],
  applied: string[],
) {
  const { paths, values } = card.details;
  const tags = [
    ...card.roles,
    ...splitTags(values.skills || ""),
    ...splitTags(values.languages || ""),
    ...splitTags(values.specialty || ""),
  ].filter((t) => t.length >= 3);
  return jobs
    .flatMap((job) => {
      const s = job.intakeForm;
      if (applied.includes(job.id) || (s && expired(s))) return [];
      const invited = card.invited.includes(job.id);
      const match = tags.find((t) =>
        [
          job.title,
          job.department,
          job.roleType,
          s?.language,
          s?.expertise,
        ].some((x) => x?.toLowerCase().includes(t.toLowerCase())),
      );
      const reason = invited
        ? "Project invitation"
        : s && paths.includes(s.path)
          ? pathways[s.path][0]
          : match;
      return reason ? [{ id: job.id, title: job.title, reason, invited }] : [];
    })
    .sort((a, b) => Number(b.invited) - Number(a.invited));
}
