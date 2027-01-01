import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DEPRECIATION_TOTAL, EQUIPMENT } from "@/lib/accounting/chart";
import { operationContext } from "@/lib/accounting/context";
import { wearPerBatch } from "@/lib/accounting/operations";
import { isAdmin } from "@/lib/auth";
import { loadLedger, loadWorkshop } from "@/lib/db";
import { todayInSyria } from "@/lib/employees";
import { formatMoney } from "@/lib/format";
import { priceIn, unlistedEquipment } from "@/lib/workshop";

import AdminHeader from "../AdminHeader";
import WarehouseDesk from "./WarehouseDesk";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "المستودع", robots: { index: false } };

export default async function WarehousePage() {
  if (!(await isAdmin())) {
    redirect(`/admin?next=${encodeURIComponent("/admin/warehouse")}`);
  }

  const [ledger, workshop] = await Promise.all([loadLedger(), loadWorkshop()]);
  const today = todayInSyria();
  const context = operationContext(ledger, [], today);
  const entries = new Map(ledger.entries.map((entry) => [entry.id, entry]));
  const figures = [
    { label: "ثمن المعدات في الدفتر", amount: context.balances[EQUIPMENT] ?? 0 },
    { label: "ما استُهلك منها حتى الآن", amount: -(context.balances[DEPRECIATION_TOTAL] ?? 0) },
    { label: "نصيب العيار الواحد", amount: wearPerBatch(context) },
  ];

  return (
    <>
      <AdminHeader
        current="/admin/warehouse"
        title="المستودع"
        intro="كل المعدات التي عندك. إضافتها هنا لا تغيّر الحسابات إلا إذا أدخلت السعر."
      />
      <div className="bg-brand-lime">
        <dl className="mx-auto flex max-w-5xl flex-wrap gap-x-14 gap-y-4 px-5 py-5 md:px-6">
          {figures.map((figure) => (
            <div key={figure.label}>
              <dt className="text-[15px]">{figure.label}</dt>
              <dd className="text-2xl font-bold tabular-nums">{formatMoney(figure.amount)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <main className="mx-auto max-w-5xl px-5 py-8 md:px-6">
        <WarehouseDesk
          today={today}
          unlisted={unlistedEquipment(ledger, workshop.equipment).length}
          equipment={workshop.equipment.map((item) => {
            const entry = item.entry === undefined ? undefined : entries.get(item.entry);
            return {
              id: item.id,
              name: item.name,
              qty: item.qty,
              note: item.note,
              entry: item.entry ?? null,
              price: priceIn(entry),
              cancelled: entry?.reversed_by !== undefined,
            };
          })}
        />
      </main>
    </>
  );
}
