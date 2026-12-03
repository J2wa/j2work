"use client";
import { createAuthClient } from "better-auth/react";
import { adminClient, inferAdditionalFields } from "better-auth/client/plugins";
import type { auth } from "./auth";
export const authClient = createAuthClient({
  fetchOptions: {
    onRequest(request) {
      if (
        request.method === "POST" &&
        request.url.toString().endsWith("/api/auth/get-session")
      ) {
        // The SDK sends an empty renewal request and the server expects JSON.
        request.headers.set("Content-Type", "application/json");
        request.body = "{}";
      }
    },
  },
  plugins: [adminClient(), inferAdditionalFields<ReturnType<typeof auth>>()],
});
