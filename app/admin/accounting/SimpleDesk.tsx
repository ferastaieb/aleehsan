"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import {
  OPERATIONS,
  OPERATION_GROUPS,
  type OperationContext,
  type OperationId,
  type Values,
} from "@/lib/accounting/operations";
import { formatMoney } from "@/lib/format";

import OperationForm from "./OperationForm";
import { primaryButton, secondaryButton } from "./ui";

type SimpleDeskProps = {
  context: OperationContext;
  accountNames: [string, string][];
};

/** Everyday operations as plain buttons; each opens a short guided form. */
export default function SimpleDesk({ context, accountNames }: SimpleDeskProps) {
  const [open, setOpen] = useState<{ id: OperationId; preset: Values; run: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const start = (id: OperationId, preset: Values = {}) => {
    setMessage(null);
    setOpen((current) => ({ id, preset, run: (current?.run ?? 0) + 1 }));
  };

  // The buttons are below the form on long screens.
  useEffect(() => {
    if (open || message) top.current?.scrollIntoView({ block: "start" });
  }, [open, message]);

  return (
    <div ref={top} className="scroll-mt-6">
      {message ? (
        <p role="status" className="mb-6 rounded-xl bg-brand-lime px-5 py-4 font-bold">{message}</p>
      ) : null}

      {open ? (
        <OperationForm
          key={open.run}
          id={open.id}
          context={context}
          preset={open.preset}
          accountNames={accountNames}
          onClose={() => setOpen(null)}
          onSaved={(saved) => {
            setOpen(null);
            setMessage(saved);
          }}
        />
      ) : (
        <>
          <section className="rounded-2xl bg-brand-ivory p-5 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-2xl font-bold">العيارات المفتوحة</h2>
              <button type="button" className={primaryButton} onClick={() => start("start_batch")}>
                بدء عيار جديد
              </button>
            </div>
            {context.openBatches.length === 0 ? (
              <p className="mt-3 text-brand-ink/75">
                لا يوجد عيار قيد العمل. ابدأ عياراً عندما تبدأ العجن، وأنهِه عندما تجهز القطع.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-brand-ink/15">
                {context.openBatches.map((batch) => (
                  <li key={batch.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div>
                      <p className="font-bold">{batch.name}</p>
                      <p className="text-[15px] text-brand-ink/75">
                        {context.products.find((item) => item.id === batch.product_id)?.name}
                        {"، تكلفته حتى الآن "}
                        {formatMoney(batch.cost)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={secondaryButton} onClick={() => start("add_batch_cost", { batch: String(batch.id) })}>
                        إضافة تكلفة
                      </button>
                      <button type="button" className={primaryButton} onClick={() => start("finish_batch", { batch: String(batch.id) })}>
                        إنهاء العيار
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <h2 className="mb-5 mt-10 text-3xl font-bold">ماذا حدث اليوم؟</h2>
          <div className="grid gap-8">
            {OPERATION_GROUPS.map((group) => (
              <section key={group.id}>
                <h3 className="mb-3 text-lg font-bold">{group.title}</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {OPERATIONS.filter((item) => item.group === group.id).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => start(item.id)}
                      className="rounded-xl border border-brand-ink/20 px-5 py-4 text-start hover:border-brand-dark hover:bg-brand-lime"
                    >
                      <span className="block text-lg font-bold">{item.title}</span>
                      <span className="block text-[15px] text-brand-ink/75">{item.summary}</span>
                    </button>
                  ))}
                  {group.id === "purchases" ? (
                    <Link
                      href="/admin/employees#payments"
                      className="rounded-xl border border-brand-ink/20 px-5 py-4 hover:border-brand-dark hover:bg-brand-lime"
                    >
                      <span className="block text-lg font-bold">دفع راتب</span>
                      <span className="block text-[15px] text-brand-ink/75">
                        من صفحة الموظفين، ويُسجَّل القيد تلقائياً.
                      </span>
                    </Link>
                  ) : null}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
