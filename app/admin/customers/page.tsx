import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { RECEIVABLES, fullChart } from "@/lib/accounting/chart";
import { operationContext } from "@/lib/accounting/context";
import { customerAccounts } from "@/lib/accounting/customers";
import { isAdmin } from "@/lib/auth";
import { loadLedger, loadStore } from "@/lib/db";
import { todayInSyria } from "@/lib/employees";
import { formatMoney, formatWhole } from "@/lib/format";

import AdminHeader from "../AdminHeader";
import CustomerDesk from "./CustomerDesk";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ديون الزبائن", robots: { index: false } };

export default async function CustomersPage() {
  if (!(await isAdmin())) {
    redirect(`/admin?next=${encodeURIComponent("/admin/customers")}`);
  }

  const [ledger, store] = await Promise.all([loadLedger(), loadStore()]);
  const context = operationContext(ledger, store.products, todayInSyria());
  const customers = customerAccounts(ledger).filter((customer) => customer.moves.length > 0);
  const debtors = customers.filter((customer) => customer.due > 0);

  return (
    <>
      <AdminHeader
        current="/admin/customers"
        title="ديون الزبائن"
        intro="كم على كل زبون، ومتى أخذ ومتى دفع. هذه الصفحة للإدارة فقط ولا تظهر الأسماء للزوار."
      />
      <div className="bg-brand-lime">
        <dl className="mx-auto flex max-w-5xl flex-wrap gap-x-14 gap-y-4 px-5 py-5 md:px-6">
          <div>
            <dt className="text-[15px]">مجموع ما لنا على الزبائن</dt>
            <dd className="text-2xl font-bold tabular-nums">{formatMoney(context.balances[RECEIVABLES] ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-[15px]">عدد من عليهم ديون</dt>
            <dd className="text-2xl font-bold tabular-nums">{formatWhole(debtors.length)}</dd>
          </div>
        </dl>
      </div>
      <main className="mx-auto max-w-5xl px-5 py-8 md:px-6">
        <CustomerDesk
          context={context}
          accountNames={fullChart(ledger.accounts).map((item) => [item.code, item.name])}
          customers={customers.map(({ name, due, since, moves }) => ({
            name,
            due,
            since,
            moves: moves
              .map(({ entry, amount }) => ({
                id: entry.id,
                date: entry.date,
                memo: entry.memo,
                note: entry.note ?? "",
                amount,
                cancellable: entry.kind !== "reversal" && entry.reversed_by === undefined,
              }))
              .reverse(),
          }))}
        />
      </main>
    </>
  );
}
