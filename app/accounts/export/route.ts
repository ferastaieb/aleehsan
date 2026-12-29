import { ledgerWorkbook, workbookResponse } from "@/lib/accounting/export";
import { cached } from "@/lib/cache";
import { loadPublicLedger } from "@/lib/db";
import { todayInSyria } from "@/lib/employees";

export const dynamic = "force-dynamic";

export async function GET() {
  const today = todayInSyria();
  const file = await cached("workbook", async () =>
    ledgerWorkbook(await loadPublicLedger(), today),
  );
  return workbookResponse(
    file,
    `alehsan-accounts-${today}.xlsx`,
    "public, max-age=60, s-maxage=300",
  );
}
