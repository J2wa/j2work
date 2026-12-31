import { randomUUID } from "node:crypto";
import { db } from "../db";
import { vault } from "./storage";
import {
  event,
  actor,
  lookup,
  write,
  must,
  permit,
  checkSection,
  items,
  rows,
  specOf,
  unpack,
} from "./server";
import { requested, section, slots, type Spec } from "./model";
import { wave, signal } from "./wav";
export function validateFile(spec: Spec, slot: string, bytes: Buffer) {
  const key = section(slot);
  must(
    bytes.length > 64 && bytes.length <= 4000000,
    "Use a file smaller than 4 MB.",
  );
  if (key === "Speech") {
    must(
      (slot === "combined" && spec.recording !== "Separate") ||
        (spec.recording !== "Continuous" &&
          ((slot === "intro" && spec.intro) ||
            spec.prompts.some((_, i) => slot === "sentence" + i))),
      "Recording slot unavailable.",
    );
    must(
      bytes.length % 2 === 0 &&
        bytes
          .subarray(0, 44)
          .equals(Buffer.from(wave(bytes.subarray(44))).subarray(0, 44)),
      "Upload readable audio.",
    );
    const seconds = (bytes.length - 44) / 32000,
      max =
        slot === "combined"
          ? 120
          : slot === "intro"
            ? Math.min(90, spec.seconds)
            : Math.min(30, spec.seconds);
    must(
      seconds >= (slot === "intro" ? 45 : 0.5) && seconds <= max,
      "Recording duration outside the allowed range.",
    );
    const samples = Int16Array.from(
      new Int16Array(Uint8Array.from(bytes.subarray(44)).buffer),
    );
    must(
      signal(samples).peak > 0.01,
      "No clear sound detected. Please record again.",
    );
    return { mime: "audio/wav", seconds };
  }
  must(
    spec[key] !== "Off" &&
      /^(?:(?:Identity|Residence)(?:Back)?|school(?:[0-9]|1[0-5]))$/.test(slot),
    "Invalid document slot.",
  );
  const mime =
    bytes.subarray(0, 5).toString() === "%PDF-" &&
    bytes.subarray(-1024).includes("%%EOF")
      ? "application/pdf"
      : bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
        ? "image/png"
        : bytes.subarray(0, 3).toString("hex") === "ffd8ff"
          ? "image/jpeg"
          : "";
  must(mime, "Choose a JPG, PNG or PDF document.");
  return { mime, seconds: 0 };
}
export async function upload(
  who: string,
  subject: string,
  slot: string,
  bytes: Buffer,
) {
  const id = randomUUID(),
    now = Date.now();
  const meta = await write(async (q) => {
    const r = await lookup(q, subject);
    await actor(q, who);
    permit(who === r.owner && r.state === "Draft" && Number(r.expires) > now);
    const data = validateFile(specOf(r), slot, bytes);
    await rows(
      q,
      "INSERT INTO verification_files VALUES (?,?,?,?,?,?,?,'pending')",
      id,
      subject,
      slot,
      data.mime,
      data.seconds,
      now,
      now + 3600000,
    );
    return data;
  });
  await vault("write", id, bytes);
  await write(async (q) => {
    const r = await lookup(q, subject);
    permit(
      who === r.owner && r.state === "Draft" && Number(r.expires) > Date.now(),
    );
    await rows(
      q,
      "UPDATE verification_files SET status='replaced',expires=? WHERE subject=? AND slot=? AND status='ready'",
      now,
      subject,
      slot,
    );
    await rows(
      q,
      "UPDATE verification_files SET status='ready',expires=? WHERE id=? AND status='pending'",
      r.expires,
      id,
    );
    await event(q, subject, who, "Uploaded " + slot);
  });
  return { id, slot, ...meta };
}
export async function readFile(who: string, subject: string, id: string) {
  const file = await write(async (q) => {
    const u = await actor(q, who),
      r = await lookup(q, subject);
    const item = (await items(q, subject)).find((f) => f.id === id);
    must(
      item && Number(r.expires) > Date.now() && r.state !== "Withdrawn",
      "File unavailable.",
      404,
    );
    if (who !== r.owner) {
      const key = section(item.slot);
      checkSection(u, r, key);
      const s = specOf(r),
        f = unpack(r);
      permit(requested(s, f).includes(key));
      if (key === "Speech") permit(slots(s, f).includes(item.slot));
      if (key === "Education")
        permit(Number(item.slot.slice(6)) < f.education.length);
      if (
        (key === "Identity" || key === "Residence") &&
        item.slot.endsWith("Back")
      )
        permit(f[key].back);
    }
    await event(q, subject, who, "Viewed " + item.slot);
    return item;
  });
  return { bytes: await vault("read", id), mime: file.mime };
}
export async function purge() {
  const q = db().$client,
    now = Date.now();
  await q.batch(
    [
      {
        sql: "UPDATE verification_cases SET form=NULL,resume_ref=NULL,sharing=0,state=CASE WHEN state IN ('Submitted','Draft') THEN 'Expired' ELSE state END WHERE expires<=? AND (form IS NOT NULL OR state='Draft')",
        args: [now],
      },
      { sql: "DELETE FROM verification_links WHERE expires<=?", args: [now] },
      {
        sql: "UPDATE verification_files SET expires=? WHERE expires>? AND NOT EXISTS (SELECT 1 FROM verification_cases c WHERE c.id=verification_files.subject)",
        args: [now, now],
      },
    ],
    "write",
  );
  const expired = await rows(
    q,
    "SELECT id FROM verification_files WHERE expires<=? ORDER BY expires LIMIT 500",
    now,
  );
  let errors = 0;
  for (let i = 0; i < expired.length; i += 8)
    await Promise.all(
      expired.slice(i, i + 8).map(async (r) => {
        try {
          await vault("delete", String(r.id));
          await rows(
            q,
            "DELETE FROM verification_files WHERE id=? AND expires<=?",
            r.id,
            now,
          );
        } catch {
          errors++;
        }
      }),
    );
  if (errors) throw Error("Evidence cleanup pending");
}
