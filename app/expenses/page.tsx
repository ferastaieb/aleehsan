import type { Metadata } from "next";

import AccountsHeader from "@/components/accounts/AccountsHeader";
import FlowBars from "@/components/FlowBars";
import LedgerList from "@/components/LedgerList";
import Pager, { paginate } from "@/components/Pager";
import { getBooks } from "@/lib/data";
import { formatMoney } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "الخارج" };

type PageProps = { searchParams: Promise<{ page?: string }> };

export default async function ExpensesPage({ searchParams }: PageProps) {
  const [{ entries, flow }, params] = await Promise.all([getBooks(), searchParams]);
  const expenses = entries.filter((entry) => entry.status === "normal" && (entry.cash < 0 || (entry.cash === 0 && (entry.usd ?? 0) < 0)));
  const { page, pages, items } = paginate(expenses, params.page, 25);

  return (
    <>
      <AccountsHeader
        current="/expenses"
        title="الخارج"
        intro="كل ما اشتريناه ودفعناه لتشغيل المبادرة، بنداً بنداً. الأجور مجموعة لكل شهر حفاظاً على خصوصية العاملين."
      />
      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-10 md:px-6 lg:grid-cols-[1fr_1.5fr]">
        <section>
          <p className="text-brand-ink/75">مجموع ما خرج من الصندوق</p>
          <p className="mb-7 text-4xl font-bold tabular-nums">{formatMoney(flow.totalOut)}</p>
          <FlowBars items={flow.out} total={flow.totalOut} tone="out" empty="لم يُسجَّل أي مصروف بعد." />
        </section>
        <section>
          <h2 className="mb-4 text-2xl font-bold">بالتفصيل، من الأحدث</h2>
          <LedgerList entries={items} emptyMessage="لم يُسجَّل أي مصروف بعد." />
          <Pager page={page} pages={pages} hrefFor={(n) => `/expenses?page=${n}`} />
        </section>
      </main>
    </>
  );
}
