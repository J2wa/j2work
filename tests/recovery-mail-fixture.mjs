// Preloaded only in the isolated integration test's child process.
import { appendFileSync } from "node:fs";
const original = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url === "https://api.resend.com/emails") {
    if (process.env.RESEND_API_KEY !== "test-only")
      throw new Error("Unexpected credentials");
    const body = await new Request(input, init).text();
    appendFileSync(process.env.TEST_RECOVERY_EMAILS, body + "\n", {
      mode: 0o600,
    });
    return Response.json({ id: crypto.randomUUID() });
  }
  return original(input, init);
};
