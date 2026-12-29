import { ledgerWorkbook, workbookResponse } from "@/lib/accounting/export";
import { isAdmin } from "@/lib/auth";
import { loadLedger } from "@/lib/db";
import { todayInSyria } from "@/lib/employees";

export const dynamic = "force-dynamic";

/** The same workbook with names and private notes, for the administration. */
export async function GET() {
  if (!(await isAdmin())) {
    return new Response("غير مسموح", { status: 403 });
  }
  const today = todayInSyria();
  return workbookResponse(
    ledgerWorkbook(await loadLedger(), today, true),
    `alehsan-admin-accounts-${today}.xlsx`,
    "private, no-store",
  );
}
