import type { Metadata } from "next";
import Link from "next/link";

import AccountsHeader from "@/components/accounts/AccountsHeader";
import EntryLines from "@/components/accounts/EntryLines";
import Pager, { paginate } from "@/components/Pager";
import { getBooks } from "@/lib/data";
import { formatDay } from "@/lib/employees";
import { formatWhole } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "كل القيود" };

type PageProps = { searchParams: Promise<{ page?: string; account?: string }> };

const STATUS_LABELS = {
  cancelled: "أُلغي بقيد تصحيح",
  correction: "تصحيح",
  normal: null,
};

export default async function JournalPage({ searchParams }: PageProps) {
  const [{ entries, chart }, params] = await Promise.all([getBooks(), searchParams]);
  const names = new Map(chart.map((item) => [item.code, item.name]));
  const account = chart.find((item) => item.code === params.account);
  const shown = account
    ? entries.filter((entry) => entry.lines.some((line) => line.account === account.code))
    : entries;
  const { page, pages, items } = paginate(shown, params.page, 20);
  const query = account ? `account=${account.code}&` : "";

  return (
    <>
      <AccountsHeader
        current="/accounts/journal"
        title="كل القيود"
        intro="دفتر اليومية كما يراه المحاسب، من الأحدث إلى الأقدم. لكل عملية طرفان متساويان."
      />
      <main className="mx-auto max-w-4xl px-5 py-10 md:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-lg font-bold">
            {account ? `قيود حساب «${account.name}»` : "كل الحسابات"}
            <span className="ms-2 text-base font-normal text-brand-ink/70">
              العدد: {formatWhole(shown.length)}
            </span>
          </p>
          {account ? (
            <Link
              href="/accounts/journal"
              className="inline-flex min-h-11 items-center rounded-full border border-brand-ink/25 px-5 font-medium hover:bg-brand-ivory"
            >
              عرض كل القيود
            </Link>
          ) : null}
        </div>
        {items.length === 0 ? (
          <p className="rounded-2xl bg-brand-ivory p-6">لا توجد قيود على هذا الحساب بعد.</p>
        ) : (
          <ol className="grid gap-4">
            {items.map((entry) => (
              <li
                key={entry.id}
                className={`rounded-2xl border border-brand-sand p-4 md:p-6 ${
                  entry.status === "cancelled" ? "bg-brand-ivory" : ""
                }`}
              >
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 className={`font-bold ${entry.status === "cancelled" ? "line-through" : ""}`}>
                    {entry.memo}
                  </h2>
                  <p className="text-sm text-brand-ink/70">
                    {formatDay(entry.date)}
                    {STATUS_LABELS[entry.status] ? (
                      <strong className="ms-2 text-brand-crust">{STATUS_LABELS[entry.status]}</strong>
                    ) : null}
                  </p>
                </div>
                <EntryLines lines={entry.lines} names={names} usd={entry.usd} rate={entry.rate} />
              </li>
            ))}
          </ol>
        )}
        <Pager page={page} pages={pages} hrefFor={(n) => `/accounts/journal?${query}page=${n}`} />
      </main>
    </>
  );
}
