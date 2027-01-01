"use client";

import type { OperationContext } from "@/lib/accounting/operations";
import { formatDay } from "@/lib/employees";
import { formatMoney, formatNumber } from "@/lib/format";

import { CancelEntryButton } from "../accounting/SmallForms";
import { primaryButton, secondaryButton } from "../accounting/ui";
import { useGuidedStep } from "../accounting/useGuidedStep";

type Customer = {
  name: string;
  due: number;
  since: string | null;
  moves: {
    id: number;
    date: string;
    memo: string;
    note: string;
    amount: number;
    cancellable: boolean;
  }[];
};

type CustomerDeskProps = {
  context: OperationContext;
  accountNames: [string, string][];
  customers: Customer[];
};

export default function CustomerDesk({ context, accountNames, customers }: CustomerDeskProps) {
  const { top, start, notice, form } = useGuidedStep(context, accountNames);
  const open = customers.filter((customer) => customer.due !== 0);
  const settled = customers.filter((customer) => customer.due === 0);

  const row = (customer: Customer) => (
    <li key={customer.name} className="rounded-2xl border border-brand-sand p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h3 className="text-xl font-bold">{customer.name || "بدون اسم"}</h3>
          <p className="text-[15px] text-brand-ink/75">
            {customer.due > 0 && customer.since
              ? `عليه دين منذ ${formatDay(customer.since)}`
              : customer.due < 0
                ? "دفع أكثر مما عليه، فله عندنا هذا المبلغ"
                : "دفع كل ما عليه"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <p className="text-2xl font-bold tabular-nums">{formatMoney(Math.abs(customer.due))}</p>
          {customer.due > 0 && customer.name ? (
            <button
              type="button"
              className={primaryButton}
              aria-label={`قبض من ${customer.name}`}
              onClick={() => start("collect", { party: customer.name })}
            >
              قبض
            </button>
          ) : null}
        </div>
      </div>
      <details className="mt-3 border-t border-brand-sand pt-2">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
          كشف الحساب
        </summary>
        <ul className="divide-y divide-brand-sand">
          {customer.moves.map((move) => (
            <li key={move.id} className="flex flex-wrap items-center justify-between gap-x-6 py-3">
              <div className="min-w-0">
                <p>{move.memo}</p>
                <p className="text-sm text-brand-ink/75">
                  {formatDay(move.date)} · القيد {move.id}
                  {move.note ? ` · ${move.note}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-5">
                <p className="font-bold tabular-nums">
                  {move.amount > 0 ? "عليه " : "نقص "}
                  {formatNumber(Math.abs(move.amount))}
                </p>
                {move.cancellable ? <CancelEntryButton id={move.id} memo={move.memo} /> : null}
              </div>
            </li>
          ))}
        </ul>
      </details>
    </li>
  );

  return (
    <div ref={top} className="scroll-mt-6">
      {notice}
      {form ?? (
        <>
          <div className="mb-8 flex flex-wrap gap-3">
            <button type="button" className={secondaryButton} onClick={() => start("old_debt")}>
              إضافة دين قديم
            </button>
            <button type="button" className={secondaryButton} onClick={() => start("sell", { pay: "credit" })}>
              بيع على الحساب
            </button>
          </div>
          {open.length > 0 ? (
            <ul className="grid gap-4">{open.map(row)}</ul>
          ) : (
            <p className="rounded-2xl bg-brand-ivory p-6">لا ديون على أحد الآن.</p>
          )}
          {settled.length > 0 ? (
            <section className="mt-10">
              <h2 className="mb-4 text-2xl font-bold">سدّدوا ما عليهم</h2>
              <ul className="grid gap-4">{settled.map(row)}</ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
