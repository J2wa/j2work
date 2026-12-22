import { z } from "zod";

const text = z.string().trim().min(1);
const publicLink = z.string().max(2048).url().refine(value => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
});
export const contact = z.strictObject({
  name: text.max(160),
  email: z.string().trim().toLowerCase().max(254).email(),
  source: z.enum(["Leads", "Email", "Leads + Email"]),
  role: text.max(180),
  domain: z.string().trim().max(120),
  status: z.enum(["Available", "Inactive", ""]),
  info: z.record(text.max(80), text.max(2000)),
  docs: z.array(z.tuple([text.max(120), publicLink])).max(12),
  check: z.string().trim().max(400),
});
export type Contact = z.infer<typeof contact>;
export function parseContacts(input: string): Contact[] {
  if (input.length > 250000) throw new Error("Too large");
  const rows = z.array(contact).min(1).max(100).parse(JSON.parse(input));
  if (new Set(rows.map(row => row.email)).size !== rows.length)
    throw new Error("Duplicate email");
  return rows;
}

// Bind a single JSON array. Test current account membership at write time.
// Replaying a batch cannot overwrite a previously imported record.
export const insertContacts = `
INSERT INTO recruiter_contacts(email, full_name, profile, imported_by, imported_at)
SELECT json_extract(j.value,'$.email'), json_extract(j.value,'$.name'), j.value, ?, ?
FROM json_each(?) j
WHERE NOT EXISTS (
  SELECT 1 FROM applicants a
  WHERE lower(trim(a.email)) = json_extract(j.value,'$.email')
)
ON CONFLICT(email) DO NOTHING
`;
export const listContacts = `
SELECT c.profile FROM recruiter_contacts c
WHERE NOT EXISTS (SELECT 1 FROM applicants a WHERE lower(trim(a.email))=c.email)
ORDER BY c.full_name COLLATE NOCASE, c.email
`;
