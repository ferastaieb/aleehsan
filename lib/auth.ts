import "server-only";

import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const AUTH_COOKIE = "charty_admin";

// Set CHARTY_ADMIN_PASSWORD in every environment: the fallback is visible in
// this public repository's history.
const ADMIN_PASSWORD = process.env.CHARTY_ADMIN_PASSWORD || "1234@@Ff";

/** False while anyone who reads the public code can sign in. */
export const hasOwnPassword = Boolean(process.env.CHARTY_ADMIN_PASSWORD);

function safeEqual(first: string, second: string) {
  const a = Buffer.from(first);
  const b = Buffer.from(second);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Cookie value for a signed-in admin. Changes whenever the password changes. */
export function adminSessionToken() {
  return createHmac("sha256", ADMIN_PASSWORD)
    .update("charty-admin-session")
    .digest("hex");
}

export function isAdminPassword(value: unknown) {
  return typeof value === "string" && safeEqual(value, ADMIN_PASSWORD);
}

export async function isAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE)?.value;
  return typeof token === "string" && safeEqual(token, adminSessionToken());
}

export async function requireAdmin() {
  if (!(await isAdmin())) {
    redirect("/admin?auth=0");
  }
}
