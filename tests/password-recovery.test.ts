import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

test(
  "Careers email recovery, link expiry, reuse and session revocation",
  { timeout: 90000 },
  async () => {
    const dir = await mkdtemp(join(tmpdir(), "careers-reset-"));
    const origin = "http://127.0.0.1:3196";
    const site = "https://careers.example.com";
    const url = "file:" + join(dir, "test.db");
    const client = createClient({ url });
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    const file = join(dir, "emails.jsonl");
    await writeFile(file, "");
    const server = spawn(
      process.execPath,
      [
        "--import",
        "./tests/recovery-mail-fixture.mjs",
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        "3196",
      ],
      {
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          NODE_ENV: "production",
          TURSO_DATABASE_URL: url,
          BETTER_AUTH_SECRET: randomUUID() + randomUUID(),
          BETTER_AUTH_URL: origin,
          CAREERS_SITE_URL: site,
          CAREERS_MAIL_DELIVERY_MODE: "live",
          RESEND_FROM_EMAIL: "careers@example.com",
          RESEND_API_KEY: "test-only",
          TEST_RECOVERY_EMAILS: file,
        },
        stdio: "inherit",
      },
    );
    const post = (path: string, data: object, source = origin) =>
      fetch(origin + "/api/auth/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: source },
        body: JSON.stringify(data),
      });
    const email = "applicant@example.com";
    const password = randomUUID();
    const newPassword = randomUUID();
    const reset = (token: string, value: string = newPassword) =>
      post("reset-password", { token, newPassword: value });
    async function mail(index: number) {
      for (let i = 0; i < 60; i++) {
        const line = (await readFile(file, "utf8")).split("\n")[index];
        if (line) {
          const message = JSON.parse(line);
          assert.deepEqual(message.to, [email]);
          assert.equal(message.bcc, undefined);
          return message;
        }
        await pause(100);
      }
      throw new Error("Expected a recovery message in the isolated mailbox");
    }
    try {
      for (let i = 0; i < 80; i++) {
        if (server.exitCode !== null) throw new Error("Test server exited");
        if ((await fetch(origin + "/login").catch(() => null))?.ok) break;
        await pause(200);
      }
      const signup = await post("sign-up/email", {
        name: "Test Applicant",
        email,
        password,
        preferredWorkSetting: "Part-Time",
        phone: "",
        referredBy: "",
        talentPoolOptIn: false,
      });
      assert.equal(signup.status, 200);
      const cookie = signup.headers
        .getSetCookie()
        .map((x) => x.split(";")[0])
        .join("; ");
      const session = async () =>
        (
          await fetch(origin + "/api/auth/get-session", { headers: { cookie } })
        ).json();
      assert.equal((await session()).user.email, email);
      const route = "request-password-reset";
      assert.equal(
        (await post(route, { email }, "https://example.org")).status,
        403,
      );
      const unknown = await post(route, { email: "missing@example.com" });
      assert.equal(unknown.status, 200);
      const generic = await unknown.json();
      const first = await post(route, { email });
      assert.equal(first.status, 200);
      assert.deepEqual(await first.json(), generic);
      const firstMail = await mail(0);
      assert.ok(firstMail.text.includes("30 minutes"));
      const link = firstMail.text.split("\n\n")[1];
      assert.ok(link.startsWith(site + "/reset-password#"));
      assert.ok(firstMail.html.includes(link));
      const token = new URL(link).hash.slice(1);
      const stored = (await client.execute("select * from verifications")).rows;
      assert.equal(stored.length, 1);
      assert.ok(!JSON.stringify(stored).includes(token));
      assert.ok(
        Math.abs(Number(stored[0].expires_at) - Date.now() - 1800000) < 30000,
      );
      await client.execute("UPDATE verifications SET expires_at=1");
      assert.equal((await reset(token)).status, 400);
      assert.equal((await post(route, { email })).status, 200);
      assert.equal((await post(route, { email })).status, 429);
      const second = new URL((await mail(1)).text.split("\n\n")[1]).hash.slice(
        1,
      );
      assert.equal((await reset(second, "short")).status, 400);
      // A password change must also retire any other pending link for this user.
      await client.execute(
        "INSERT INTO verifications (id, identifier, value, expires_at, created_at, updated_at) SELECT 'other-reset', 'careers-reset:pending', value, expires_at, created_at, updated_at FROM verifications WHERE expires_at > 1 LIMIT 1",
      );
      assert.equal((await reset(second)).status, 200);
      assert.equal(
        (
          await client.execute(
            "SELECT id FROM verifications WHERE id='other-reset'",
          )
        ).rows.length,
        0,
      );
      assert.equal(await session(), null);
      assert.equal((await reset(second)).status, 400);
      assert.equal(
        (await post("sign-in/email", { email, password })).status,
        401,
      );
      assert.equal(
        (await post("sign-in/email", { email, password: newPassword })).status,
        200,
      );
      const notice = await mail(2);
      assert.ok(notice.subject.includes("was changed"));
      assert.ok(!notice.text.includes(second));
    } finally {
      server.kill("SIGTERM");
      if (server.exitCode === null)
        await new Promise((resolve) => server.once("exit", resolve));
      client.close();
      await rm(dir, { recursive: true, force: true });
    }
  },
);
