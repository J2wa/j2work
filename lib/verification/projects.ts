import type { Spec } from "./model";

// Pin the six published roles to their immutable IDs. Copies and unrelated
// jobs with similar titles or optional verification templates stay optional.
const projects = new Map([
  ["83c9c083-02b6-4406-b530-b166a4642470", "American English"],
  ["8e031a0b-66cb-4e46-bec6-e129a39058f5", "British English"],
  ["7c9e6e78-53dc-4e6a-8b3a-fbaf2f05de52", "Canadian English"],
  ["3a23475b-b3eb-4b66-942f-bbba0beed7c4", "Australian English"],
  ["694a0fd8-ae16-49f0-b7ae-537d0f303bfb", "South African English"],
  ["3429adba-3b90-4236-99c5-1d2bf15ba5dc", "Singapore English"],
]);

export function requiredVariety(jobId: string) {
  return projects.get(jobId);
}

export function matchesProject(spec: Spec, jobId: string) {
  return (
    !!requiredVariety(jobId) &&
    spec.job === jobId &&
    spec.language === "English" &&
    spec.variety === requiredVariety(jobId)
  );
}

export function verificationPath(jobId: string) {
  return "/careers/verification?job=" + encodeURIComponent(jobId);
}
