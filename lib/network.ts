import { z } from "zod";
import { formSchema, examNames, type Details } from "./intake";
const short = z.string().trim().max(120);
export const filtersSchema = z.strictObject({
  q: short,
  path: short,
  skills: short,
  language: short,
  country: short,
  equipment: short,
  domain: short,
  job: short,
  verified: z.boolean(),
  available: z.boolean(),
  sample: z.boolean(),
  shortlist: short,
  minimum: z.number().int().min(0).max(80),
});
export type Filters = z.infer<typeof filtersSchema>;
export const emptyFilters: Filters = {
  q: "",
  path: "",
  skills: "",
  language: "",
  country: "",
  equipment: "",
  domain: "",
  job: "",
  verified: false,
  available: false,
  sample: false,
  shortlist: "",
  minimum: 0,
};
const name = z.string().trim().min(1).max(80);
const ids = z.array(short.min(1)).min(1).max(40);
export const commandSchema = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("template"), name, form: formSchema }),
  z.strictObject({ op: z.literal("save"), name, filters: filtersSchema }),
  z.strictObject({
    op: z.literal("search"),
    filters: filtersSchema,
    page: z.number().int().min(0).max(100000),
  }),
  z.strictObject({
    op: z.literal("verify"),
    id: short.min(1),
    revision: short.min(1),
    verified: z.boolean(),
  }),
  z.strictObject({
    op: z.literal("shortlist"),
    ids,
    item: name,
    remove: z.boolean(),
  }),
  z.strictObject({ op: z.literal("invite"), ids, item: short.min(1) }),
  z.strictObject({
    op: z.literal("assessment"),
    ids,
    item: z.enum(Object.keys(examNames)),
  }),
]);
export type Command = z.infer<typeof commandSchema>;
export type Candidate = {
  id: string;
  name: string;
  email: string;
  details: Details;
  hours: number | null;
  verified: boolean;
  revision: string;
  lists: string[];
  assessments: string[];
  invites: string[];
  application: string;
  eligible: boolean;
  roles: string[];
};
export type Results = { rows: Candidate[]; total: number };
