// A new dedicated database is migrated on deployment; absent credentials never
// fall back to ephemeral filesystem storage in production.
if (process.env.VERCEL_ENV === "preview") {
  const { execFileSync } = await import("node:child_process");
  execFileSync("npm", ["run", "test:talent"], { stdio: "inherit" });
}
if (process.env.TURSO_DATABASE_URL) {
  const { migrate } = await import("drizzle-orm/libsql/migrator");
  const { db } = await import("../lib/db");
  await migrate(db(), { migrationsFolder: "./drizzle" });
  console.log("Database migrations applied.");
  if (process.env.VERCEL_ENV === "production" && process.env.P5_WORKFORCE_ENABLED === "1") {
    // Verify the directory migration without logging individual applicant information.
    const result = await db().$client.execute(
      "SELECT reason, count(*) AS total FROM talent_directory GROUP BY reason ORDER BY reason"
    );
    console.log("Careers directory totals", JSON.stringify(Object.fromEntries(
      result.rows.map(row => [String(row.reason), Number(row.total)])
    )));
  }
} else {
  console.log(
    "Turso is not connected yet. Publishing the public pages with registration paused.",
  );
}

export {};
