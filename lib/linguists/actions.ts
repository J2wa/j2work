import { z } from "zod";
import { db } from "../db";
import {
  profile,
  languageName,
  exam,
  skills,
  cutoff,
  matches,
  type Exam,
  type Task,
  type ReviewItem,
  pending,
} from "./model";
import { skillTasks, draw } from "./tasks";
import { summary } from "./store";
import type { InValue, Transaction } from "@libsql/client";

const id = z.string().uuid();
const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("save"),
    id: id.optional(),
    revision: z.number().int().optional(),
    profile,
  }),
  z.strictObject({
    action: z.literal("start"),
    card: id,
    track: z.string().min(1).max(64),
    live: z.boolean().optional(),
  }),
  z.strictObject({
    action: z.literal("submit"),
    id,
    answers: z.array(z.string().trim().min(1).max(1800)).max(30),
    consent: z.literal(true),
    clips: z.array(z.string().max(660000)).max(2).optional(),
  }),
  z.strictObject({
    action: z.literal("appeal"),
    id,
    reason: z.string().trim().min(4).max(500),
  }),
  z.strictObject({ action: z.literal("cancel"), id }),
  z.strictObject({ action: z.literal("publish"), exam }),
  z.strictObject({ action: z.literal("retire"), id }),
  z.strictObject({ action: z.literal("claim"), id }),
  z.strictObject({ action: z.literal("release"), id }),
  z.strictObject({
    action: z.literal("review"),
    id,
    marks: z.array(z.number().int().min(0).max(2)).max(30),
    critical: z.boolean(),
    feedback: z.string().trim().min(5).max(1000),
    outcome: z.enum(["Score", "Clarify", "Resubmit", "Escalate"]),
  }),
]);
export class Invalid extends Error {}
function check(
  value: unknown,
  message = "That item is no longer available. Refresh and try again.",
): asserts value {
  if (!value) throw new Invalid(message);
}
export function clip(value: string) {
  const match =
    /^data:audio\/(webm|ogg|mp4)(?:;codecs=[\w.,-]+)?;base64,([a-zA-Z0-9+/]+=*)$/i.exec(
      value,
    );
  check(match, "Use a WebM, Ogg or M4A recording.");
  const data = Buffer.from(match[2], "base64"),
    mime = match[1].toLowerCase();
  check(
    data.length > 100 &&
      data.length < 490000 &&
      (mime === "webm"
        ? data.subarray(0, 4).toString("hex") === "1a45dfa3"
        : mime === "ogg"
          ? data.subarray(0, 4).toString() === "OggS"
          : data.subarray(4, 8).toString() === "ftyp"),
    "Record a valid clip under 490 KB.",
  );
  return { mime: "audio/" + mime, data };
}
export function grade(marks: number[], role: string, critical: boolean) {
  const total = marks.reduce((n, v) => n + v, 0);
  const score = Math.floor((total * 100) / (marks.length * (role ? 1 : 2)));
  return { score, pass: !critical && score >= (role ? cutoff(role) : 75) };
}
export async function executeAction(
  raw: unknown,
  actor: string,
  admin: boolean,
) {
  const input = command.parse(raw);
  const tx = await db().$client.transaction("write");
  try {
    const result = await apply(tx, input, actor, admin);
    await tx.commit();
    return result;
  } finally {
    tx.close();
  }
}
async function apply(
  tx: Transaction,
  b: z.infer<typeof command>,
  actor: string,
  admin: boolean,
) {
  const run = (sql: string, ...args: InValue[]) => tx.execute({ sql, args });
  const first = async (sql: string, ...args: InValue[]) =>
    (await run(sql, ...args)).rows[0];
  const now = Date.now();
  const user = await first(
    "SELECT role FROM applicants WHERE id=? AND coalesce(banned,0)=0",
    actor,
  );
  check(user);
  const reviewer =
    admin && ["admin", "super_admin"].includes(String(user.role));
  if (b.action === "publish" || b.action === "retire") {
    check(reviewer);
    if (b.action === "retire") {
      await run("UPDATE linguist_exams SET active=0 WHERE id=?", b.id);
      return {};
    }
    const e = { ...b.exam, language: languageName(b.exam.language) };
    check(
      !e.required || e.job,
      "Select a role before requiring a calibration.",
    );
    check(
      e.cases.length >=
        (e.role === "QA reviewer" || e.role === "Language lead"
          ? 20
          : e.role === "Speech evaluator"
            ? 10
            : 2),
      "Add the required number of reference cases.",
    );
    check(
      new Set(e.cases.map((c) => c.prompt.toLowerCase())).size ===
        e.cases.length,
      "Use distinct cases.",
    );
    if (e.job)
      check(
        await first("SELECT id FROM jobs WHERE id=? AND is_active=1", e.job),
      );
    if (e.required)
      check(
        !(await first(
          "SELECT id FROM linguist_exams WHERE job=? AND active=1 AND required=1",
          e.job,
        )),
        "This role already has a required assessment.",
      );
    await run(
      "INSERT INTO linguist_exams(id,job,language,spec,created,author,required) VALUES (?,?,?,?,?,?,?)",
      crypto.randomUUID(),
      e.job || null,
      e.language,
      JSON.stringify(e),
      now,
      actor,
      +e.required,
    );
    return {};
  }
  if (b.action === "save") {
    const p = { ...b.profile, language: languageName(b.profile.language) },
      card = b.id || crypto.randomUUID();
    const duplicate = await first(
      "SELECT id FROM linguist_cards WHERE owner=? AND language=? AND variety=? AND id<>?",
      actor,
      p.language,
      p.variety,
      card,
    );
    check(!duplicate, "This language and variety are already saved.");
    if (b.id) {
      const current = await first(
        "SELECT * FROM linguist_cards WHERE id=? AND owner=? AND revision=?",
        card,
        actor,
        b.revision ?? 0,
      );
      check(current, "Profile changed. Please refresh.");
      const old = profile.parse(JSON.parse(String(current.details)));
      check(
        old.language === p.language && old.variety === p.variety,
        "Add a separate card for another language or variety.",
      );
      if (p.context !== old.context || p.background !== old.background)
        await run(
          "UPDATE linguist_attempts SET state='Superseded',assigned=NULL WHERE track='Background' AND card=?",
          card,
        );
      await run(
        "UPDATE linguist_cards SET details=?,updated=?,revision=revision+1 WHERE id=?",
        JSON.stringify(p),
        now,
        card,
      );
    } else {
      check(
        Number(
          (
            await first(
              "SELECT count(*) n FROM linguist_cards WHERE owner=?",
              actor,
            )
          ).n,
        ) < 40,
        "Language profile limit reached.",
      );
      await run(
        "INSERT INTO linguist_cards(id,owner,language,variety,details,updated) VALUES (?,?,?,?,?,?)",
        card,
        actor,
        p.language,
        p.variety,
        JSON.stringify(p),
        now,
      );
    }
    return { card };
  }
  if (b.action === "start") {
    const c = await first(
      "SELECT * FROM linguist_cards WHERE id=? AND owner=?",
      b.card,
      actor,
    );
    check(c);
    const p = profile.parse(JSON.parse(String(c.details)));
    const prev = await first(
      "SELECT * FROM linguist_attempts WHERE card=? AND track=? AND state!='Superseded' ORDER BY created DESC LIMIT 1",
      b.card,
      b.track,
    );
    if (prev?.state === "Draft" && !b.live)
      return {
        id: prev.id,
        tasks: JSON.parse(String(prev.tasks)).map(
          ({ prompt, listen }: Task) => ({ prompt, listen }),
        ),
      };
    check(
      !prev ||
        (!pending.includes(String(prev.state)) && prev.state !== "Passed"),
      "An assessment is already open or passed.",
    );
    let tasks: Task[] = [],
      label = b.track;
    if (b.track === "Background") {
      check(
        p.background === "First language" && p.context.trim().length >= 5,
        "Describe how you grew up using this language first.",
      );
      tasks = [{ prompt: "Review first-language declaration" }];
    } else if (skills.some((s) => s === b.track)) {
      tasks = skillTasks(
        p.language,
        b.track,
        prev ? JSON.parse(String(prev.tasks)) : [],
      );
      if (b.live || !tasks.length)
        tasks = [
          { prompt: "Live task 1", live: true },
          { prompt: "Live task 2", live: true },
        ];
    } else {
      const row = await first(
        "SELECT * FROM linguist_exams WHERE id=? AND active=1",
        b.track,
      );
      check(row);
      const e: Exam = JSON.parse(String(row.spec));
      check(
        matches(p, { ...e, id: b.track, active: true, count: e.cases.length }),
      );
      for (const skill of e.skills)
        check(
          await first(
            "SELECT id FROM linguist_attempts WHERE card=? AND track=? AND state='Passed'",
            b.card,
            skill,
          ),
          "Complete the required skills first.",
        );
      tasks = draw(e.cases, e.cases.length);
      label = e.title + " · " + e.role;
    }
    const attempt = crypto.randomUUID(),
      auto = b.track === "Background" || tasks[0].live === true;
    const double =
      b.track !== "Background" &&
      Number(
        (
          await first(
            `SELECT count(*) n FROM linguist_attempts a JOIN linguist_cards c ON c.id=a.card WHERE c.language=? AND a.submitted IS NOT NULL AND a.track!='Background'`,
            p.language,
          )
        ).n,
      ) < 20;
    await run(
      "INSERT INTO linguist_attempts(id,card,track,label,version,tasks,answers,state,created,submitted,double_review) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      attempt,
      b.card,
      b.track,
      label,
      "v1",
      JSON.stringify(tasks),
      auto
        ? JSON.stringify(
            tasks.map(() =>
              b.track === "Background"
                ? p.context
                : "Arrange a live assessment with the applicant.",
            ),
          )
        : null,
      auto ? "Submitted" : "Draft",
      now,
      auto ? now : null,
      +double,
    );
    return {
      id: attempt,
      tasks: auto
        ? []
        : tasks.map(({ prompt, listen }) => ({ prompt, listen })),
    };
  }
  const a = await first(
    `SELECT ${summary},a.card,a.assigned,a.claimed,a.tasks,a.answers,a.appeal,a.double_review,c.owner,c.details,e.spec
 FROM linguist_attempts a JOIN linguist_cards c ON c.id=a.card LEFT JOIN linguist_exams e ON e.id=a.track WHERE a.id=?`,
    b.id,
  );
  check(a);
  const tasks: Task[] = JSON.parse(String(a.tasks));
  if (b.action === "cancel" || b.action === "appeal" || b.action === "submit") {
    check(a.owner === actor);
    if (b.action === "appeal") {
      check(
        ["Retry", "Clarify", "Resubmit"].includes(String(a.state)) && !a.appeal,
      );
      check(
        !(await first(
          "SELECT id FROM linguist_attempts WHERE card=? AND track=? AND created>?",
          a.card,
          a.track,
          a.created,
        )),
        "A newer assessment exists.",
      );
      await run(
        "UPDATE linguist_attempts SET state='Appealed',appeal=?,assigned=NULL WHERE id=?",
        b.reason,
        b.id,
      );
      return {};
    }
    check(a.state === "Draft");
    if (b.action === "cancel") {
      await run("DELETE FROM linguist_attempts WHERE id=?", b.id);
      return {};
    }
    check(b.answers.length === tasks.length, "Answer each question.");
    check(
      (b.clips?.length || 0) === (a.track === "Speaking" ? 2 : 0),
      "Attach both recordings.",
    );
    for (const [i, v] of (b.clips || []).entries()) {
      const { mime, data } = clip(v);
      await run(
        "INSERT INTO linguist_audio VALUES(?,?,?,?,?)",
        b.id,
        i,
        mime,
        data,
        now + 30 * 86400000,
      );
    }
    await run(
      "UPDATE linguist_attempts SET answers=?,submitted=?,state='Submitted' WHERE id=?",
      JSON.stringify(b.answers),
      now,
      b.id,
    );
    return {};
  }
  check(
    reviewer &&
      a.owner !== actor &&
      ["Submitted", "Second review", "Adjudication", "Appealed"].includes(
        String(a.state),
      ),
  );
  const reviews = (
    await run(
      "SELECT reviewer,result FROM linguist_reviews WHERE attempt=? ORDER BY created",
      b.id,
    )
  ).rows;
  check(
    !reviews.some((r) => r.reviewer === actor),
    "Another reviewer is required.",
  );
  const spec: Exam | undefined = a.spec
    ? JSON.parse(String(a.spec))
    : undefined;
  if (b.action === "claim") {
    check(
      !a.assigned || a.assigned === actor || Number(a.claimed) < now - 3600000,
      "Another reviewer is working on this assessment.",
    );
    await run(
      "UPDATE linguist_attempts SET assigned=?,claimed=? WHERE id=?",
      actor,
      now,
      b.id,
    );
    const info = profile.parse(JSON.parse(String(a.details)));
    const audio = (
      await run(
        "SELECT slot FROM linguist_audio WHERE attempt=? AND expires>?",
        b.id,
        now,
      )
    ).rows.map((r) => Number(r.slot));
    const result: ReviewItem = {
      id: b.id,
      label: [info.language, info.variety, String(a.label)]
        .filter(Boolean)
        .join(" · "),
      state: String(a.state),
      track: String(a.track),
      tasks,
      answers: JSON.parse(String(a.answers)),
      audio,
      version: String(a.version),
      created: Number(a.created),
      submitted: Number(a.submitted),
      decided: null,
      feedback: null,
      score: null,
      appeal: a.appeal ? String(a.appeal) : null,
      contact:
        tasks[0].live === true
          ? String(
              (await first("SELECT email FROM applicants WHERE id=?", a.owner))
                .email,
            )
          : undefined,
      credentials: spec
        ? [info.credentials, info.experience].filter(Boolean).join(" · ")
        : undefined,
      criteria: spec?.guidelines,
      background: a.track === "Background" ? info.background : undefined,
      prior:
        a.state === "Adjudication"
          ? reviews.map((r) => String(r.result))
          : undefined,
    };
    return result;
  }
  check(
    a.assigned === actor && Number(a.claimed) > now - 3600000,
    "Your review hold has expired. Reopen the queue to claim it again.",
  );
  if (b.action === "release") {
    await run("UPDATE linguist_attempts SET assigned=NULL WHERE id=?", b.id);
    return {};
  }
  check(b.action === "review");
  check(
    b.marks.length === tasks.length && (!spec || b.marks.every((v) => v <= 1)),
    "Complete every score.",
  );
  if (a.track === "Speaking" && !tasks[0].live && b.outcome === "Score")
    check(
      Number(
        (
          await first(
            "SELECT count(*) n FROM linguist_audio WHERE attempt=? AND expires>?",
            b.id,
            now,
          )
        ).n,
      ) === 2,
      "Audio expired. Request a resubmission.",
    );
  const { score, pass } = grade(b.marks, spec?.role || "", b.critical);
  const verdict =
    b.outcome === "Score" ? (pass ? "Passed" : "Retry") : b.outcome;
  let state: string = verdict;
  if (b.outcome === "Escalate") state = "Second review";
  else if (
    a.state === "Submitted" &&
    b.outcome === "Score" &&
    (a.double_review ||
      score === 50 ||
      score === 75 ||
      score === 90 ||
      score === 95)
  )
    state = "Second review";
  else if (a.state === "Second review" && reviews.length) {
    const last = JSON.parse(String(reviews.at(-1)!.result));
    if (last.verdict !== "Escalate" && last.verdict !== verdict)
      state = "Adjudication";
  }
  await run(
    "INSERT INTO linguist_reviews VALUES (?,?,?,?)",
    b.id,
    actor,
    now,
    JSON.stringify({ ...b, verdict, score }),
  );
  const final = !pending.includes(state);
  await run(
    "UPDATE linguist_attempts SET assigned=NULL,claimed=NULL,state=?,feedback=?,score=?,decided=? WHERE id=?",
    state,
    final ? b.feedback : null,
    final && b.outcome === "Score" && a.track !== "Background" ? score : null,
    final ? now : null,
    b.id,
  );
  return { state };
}
