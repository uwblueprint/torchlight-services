import { cookies } from "next/headers";
import { forbidden } from "next/navigation";
import { getSession, mocksEnabled } from "@/lib/api/client";
import type { User } from "@/lib/api/types";
import { DEMO_ADMIN } from "@/lib/demo-admin";

// AUTH-01 cookie contract: the staff access token is httpOnly and httpOnly stays, so only the
// server ever sees it. FE-03 sets it at sign-in; this module reads it and forwards it.
export const SESSION_COOKIE = "torchlight_session";

/**
 * The staff session, resolved on the server for every render.
 *
 * Fixtures are the only way to get an administrator without a real token, and they are
 * compiled out of production builds (next.config.ts rejects them).
 */
export async function getStaffToken(): Promise<string | null> {
  if (mocksEnabled) return null;
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function getAdminSession(): Promise<User | null> {
  if (mocksEnabled) return DEMO_ADMIN;

  const token = await getStaffToken();
  if (!token) return null;

  return getSession(token);
}

export async function requireAdmin(): Promise<User> {
  const user = await getAdminSession();
  if (!user || user.role !== "admin" || user.status !== "active") {
    forbidden();
  }
  return user;
}
