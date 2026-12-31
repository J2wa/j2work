import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { strToU8, zipSync, Zip, ZipPassThrough } from "fflate";
import { readResume } from "../careers-storage";
import {
  actor,
  write,
  permit,
  lookup,
  hash,
  event,
  items,
  rows,
  brief,
  unpack,
  must,
} from "./server";
import { vault } from "./storage";
import { wave } from "./wav";
import { badges, slots, type Case } from "./model";

export async function authorized(
  ids: string[],
  who: string,
  token: string,
  action: string,
) {
  return write(async (q) => {
    if (token) {
      permit(/^[a-f0-9]{64}$/.test(token));
      const [link] = await rows(
        q,
        "SELECT subject FROM verification_links WHERE digest=? AND expires>?",
        hash(token),
        Date.now(),
      );
      permit(link);
      ids = [String(link.subject)];
    } else permit((await actor(q, who)).admin);
    const records: {
      c: Case;
      audio: string[];
      owner: string;
      cuts: number[];
      resume: string;
      education: string[];
    }[] = [];
    for (const id of ids) {
      const row = await lookup(q, id),
        c = brief(row);
      permit(
        row.owner !== who &&
          c.sharing &&
          c.state === "Approved" &&
          !!c.spec.client &&
          c.expires > Date.now(),
      );
      const f = unpack(row);
      const list = await items(q, id);
      const audio = slots(c.spec, f).map((slot) => {
        const file = list.find((i) => i.slot === slot);
        must(file, "One or more recordings have expired.", 410);
        return file.id;
      });
      await event(q, id, who || "Client link", action);
      records.push({
        c,
        audio,
        owner: String(row.owner),
        cuts: f.cuts,
        resume: String(row.resume_ref || ""),
        education: f.education.map((x) =>
          [
            x.level,
            x.institution,
            x.country,
            x.years,
            x.language,
            x.qualification,
          ]
            .filter(Boolean)
            .join(" · "),
        ),
      });
    }
    must(
      records.length &&
        records.every((r) => r.c.spec.client === records[0].c.spec.client),
      "Select approved cases for a single client.",
    );
    return records;
  });
}
type RecordSet = Awaited<ReturnType<typeof authorized>>;
function values(c: Case) {
  return [
    c.name,
    c.spec.title,
    c.spec.language,
    c.spec.variety,
    String(c.decisions.Speech?.score ?? ""),
    badges(c.decisions).join(", "),
    new Date(c.completed).toISOString().slice(0, 10),
    c.spec.client,
  ];
}
const headings = [
  "Name",
  "Assessment",
  "Language",
  "Variety",
  "Speech score (%)",
  "Review outcomes",
  "Approved",
  "Client",
];
export function sheet(records: RecordSet) {
  const xml = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu, "");
  const ns = "http://schemas.openxmlformats.org";
  const body = [
    [...headings, "Education"],
    ...records.map((r) => [...values(r.c), r.education.join(" / ")]),
  ]
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        row
          .map(
            (v, j) =>
              '<c r="' +
              String.fromCharCode(65 + j) +
              (i + 1) +
              '" t="inlineStr"><is><t>' +
              xml(v) +
              "</t></is></c>",
          )
          .join("") +
        "</row>",
    )
    .join("");
  return zipSync({
    "[Content_Types].xml": strToU8(
      `<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets><sheet name="Candidates" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      `<worksheet xmlns="${ns}/spreadsheetml/2006/main"><cols><col min="1" max="5" width="26" customWidth="1"/><col min="6" max="6" width="68" customWidth="1"/><col min="7" max="9" width="32" customWidth="1"/></cols><sheetData>${body}</sheetData><autoFilter ref="A1:I${records.length + 1}"/></worksheet>`,
    ),
  });
}
export async function report(records: RecordSet) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(
    await readFile(
      join(
        process.cwd(),
        "node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff",
      ),
    ),
    { subset: true },
  );
  const blue = rgb(0.04, 0.2, 0.55),
    ink = rgb(0.09, 0.16, 0.26);
  for (const { c, education } of records) {
    let page = pdf.addPage([595, 842]),
      y = 786;
    function line(text: string, size = 11, color = ink) {
      let buf = "";
      const flush = () => {
        if (y < 55) {
          page = pdf.addPage([595, 842]);
          y = 785;
        }
        page.drawText(buf, { x: 48, y, font, size, color });
        buf = "";
        y -= size + 7;
      };
      for (const char of text.replace(/\s+/g, " ")) {
        if (font.widthOfTextAtSize(buf + char, size) > 496) flush();
        buf += char;
      }
      flush();
    }
    line("ACES INTELLIGENCE     /     CAREERS", 11, blue);
    y -= 12;
    line("Language verification report", 25, blue);
    y -= 12;
    values(c).forEach((v, i) => {
      if (v) {
        line(headings[i].toUpperCase(), 9, blue);
        line(v, 12);
        y -= 5;
      }
    });
    if (education.length) {
      line("EDUCATION REPORTED BY CANDIDATE", 9, blue);
      education.forEach((v) => line(v));
    }
    y -= 10;
    line(
      "A reviewed first-language declaration reflects the applicant’s account of their background. Identity and residence checks are separate from language proficiency.",
      10,
    );
    line(
      "Private recruitment use only  ·  Reference " + c.id.slice(0, 8),
      10,
      blue,
    );
  }
  return pdf.save();
}
export function archive(records: RecordSet) {
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const z = new Zip((err, chunk, final) => {
        if (err) throw err;
        controller.enqueue(chunk);
        if (final) controller.close();
      });
      function add(name: string, data: Uint8Array) {
        const f = new ZipPassThrough(name);
        z.add(f);
        f.push(data, true);
      }
      try {
        add("Candidates.xlsx", sheet(records));
        for (const entry of records) {
          const { c, audio, owner, resume, cuts } = entry,
            dir = "Candidate-" + c.id + "/";
          add(dir + "Verification.pdf", await report([entry]));
          if (resume) {
            const file = await readResume(resume, owner);
            must(file, "Resume unavailable.");
            add(
              dir + "Resume." + (resume.endsWith(".pdf") ? "pdf" : "docx"),
              new Uint8Array(await file.arrayBuffer()),
            );
          }
          let pieces: Buffer[] = [];
          for (const id of audio)
            pieces.push((await vault("read", id)).subarray(44));
          const combined = Buffer.concat(pieces);
          if (pieces.length === 1) {
            const points = [
              0,
              ...cuts.map((t) => Math.round(t * 16000) * 2),
              combined.length,
            ];
            pieces = points
              .slice(1)
              .map((v, i) => combined.subarray(points[i], v));
          }
          pieces.forEach((pcm, i) =>
            add(
              dir +
                (c.spec.intro && i === 0
                  ? "Introduction"
                  : "Sentence-" + (i + 1 - Number(c.spec.intro))) +
                ".wav",
              wave(pcm),
            ),
          );
          add(dir + "Combined.wav", wave(combined));
          add(
            dir + "Reading.txt",
            strToU8(c.spec.prompts.map((s, i) => i + 1 + ". " + s).join("\n")),
          );
        }
        z.end();
      } catch {
        controller.error(
          new Error("Could not complete the candidate package."),
        );
      }
    },
  });
}
