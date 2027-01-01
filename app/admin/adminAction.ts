import "server-only";

import { LedgerError } from "@/lib/accounting/engine";
import { isAdmin } from "@/lib/auth";

import type { ActionResult } from "./accounting/actions";

/** Runs a change for a signed-in admin and turns refusals into messages. */
export async function adminAction(change: () => Promise<string>): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return { ok: false, error: "انتهت الجلسة. سجّل الدخول من جديد." };
  }
  try {
    return { ok: true, message: await change() };
  } catch (error) {
    if (error instanceof LedgerError) return { ok: false, error: error.message };
    console.error("Saving failed", error);
    return { ok: false, error: "تعذّر الحفظ. تأكد من الاتصال ثم أعد المحاولة." };
  }
}
