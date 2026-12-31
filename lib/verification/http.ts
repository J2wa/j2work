import { NextRequest } from "next/server";
import { ZodError } from "zod";
import { getSession } from "../auth";
import { sameOrigin, fail, serviceError } from "../http";
import { allowVerification } from "../limits";
import { must, Problem } from "./server";
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
export function respond(
  fn: (req: NextRequest, who: string) => Promise<Response>,
  allowLink = false,
) {
  return async (req: NextRequest) => {
    try {
      if (req.method !== "GET" && !sameOrigin(req))
        return fail("Invalid origin.", 403);
      const user =
        allowLink && req.headers.has("x-review-token")
          ? null
          : await getSession();
      if (!user && !(allowLink && req.headers.has("x-review-token")))
        return fail("Sign in first.", 401);
      if (user && req.method !== "GET")
        must(
          await allowVerification(user.user.id),
          "Too many requests. Please try later.",
          429,
        );
      return await fn(req, user?.user.id || "");
    } catch (e) {
      if (e instanceof Problem) return fail(e.message, e.code);
      if (e instanceof ZodError)
        return fail(
          "Check " + e.issues[0].path.join(" · ") + ". " + e.issues[0].message,
        );
      if (e instanceof SyntaxError) return fail("Check your submission.");
      return serviceError(e);
    }
  };
}
