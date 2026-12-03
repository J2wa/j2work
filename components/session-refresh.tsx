"use client";

import { authClient } from "@/lib/auth-client";

export function SessionRefresh() {
  // Better Auth checks on mount and when the tab becomes visible.
  authClient.useSession();
  return null;
}
