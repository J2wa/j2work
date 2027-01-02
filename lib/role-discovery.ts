import {
  extractEligibleCountry,
  extractLanguages,
  extractWorkType,
  type JobTextFields,
} from "./role-metadata";
import { formatRoleLabel } from "./role-display";

export function locations(job: JobTextFields) {
  const raw = job.eligibleCountry?.trim() || job.location?.trim() || "";
  const parts = /southeast.*east asia/i.test(raw) ? [raw] : raw.split(/[,;|]/);
  const normalized = parts
    .map((part) => extractEligibleCountry({ location: part }))
    .filter(
      (x) =>
        x &&
        !/^(remote|american|australian|british|south african|canadian)$/i.test(
          x,
        ),
    );
  if (!normalized.length && !raw) {
    const fallback = extractEligibleCountry(job);
    if (fallback && fallback !== "Remote") normalized.push(fallback);
  }
  return [...new Set(normalized)];
}

export function roleMatches(
  job: JobTextFields & { workSetting: string },
  query: string,
) {
  const text = [
    job.title,
    job.summary,
    job.department,
    job.location,
    ...locations(job),
    ...extractLanguages(job),
    extractWorkType(job),
    job.remote ? "remote" : "on-site",
    formatRoleLabel(job.workSetting),
    job.roleType,
  ]
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every(
      (token) =>
        text.includes(token) ||
        (token === "multimodal" &&
          /\b(image|visual|video|multimedia)\b/.test(text)) ||
        (token === "qa" && /\bquality\b/.test(text)) ||
        (token === "quality" && /\bqa\b/.test(text)),
    );
}

export function roleFamily(job: JobTextFields) {
  const title = job.title || "";
  if (/audio|speech|voice|conversation|dialogue/i.test(title))
    return "Speech & audio";
  if (/video|visual|music|image|creative/i.test(title))
    return "Creative & media";
  if (/language|linguist|translat|localiz/i.test(title)) return "Language";
  if (/collect|recording|capture/i.test(title)) return "Data collection";
  return extractWorkType(job);
}

// Keep urgency ordering within each family while showing different kinds of work first.
export function mixFamilies<T extends JobTextFields>(jobs: T[]) {
  const counts = new Map<string, number>();
  return jobs
    .map((job) => {
      const family = roleFamily(job);
      const index = counts.get(family) ?? 0;
      counts.set(family, index + 1);
      return { index, job };
    })
    .sort((a, b) => a.index - b.index)
    .map(({ job }) => job);
}

export function roleTime(job: JobTextFields) {
  const terms = job.intakeForm?.eligibility ?? "";
  return terms
    .split(/[·;|\n]/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length < 66 &&
        /\b(?:hours?|hrs?|year|months?|weeks?)\b/i.test(s) &&
        !/\bage|older|years old/i.test(s),
    )
    .join(" · ");
}

export function applicationMinutes(job: JobTextFields) {
  const spec = job.intakeForm;
  if (!spec) return 3;
  return 3 + Math.ceil((spec.questions?.length ?? 0) * 0.75);
}
