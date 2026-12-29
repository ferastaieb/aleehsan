import type { Metadata } from "next";

import AccountsHeader from "@/components/accounts/AccountsHeader";
import FlowBars from "@/components/FlowBars";
import LedgerList from "@/components/LedgerList";
import Pager, { paginate } from "@/components/Pager";
import type { PublicEntry } from "@/lib/accounting/public";
import { getBooks } from "@/lib/data";
import { formatMoney } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "الداخل" };

type PageProps = { searchParams: Promise<{ page?: string }> };

/** Dollars given or found; buying dollars with pounds is not income. */
const isDollarIncome = (entry: PublicEntry) => (entry.usd ?? 0) > 0 && entry.cash === 0;

export default async function IncomePage({ searchParams }: PageProps) {
  const [{ entries, flow }, params] = await Promise.all([getBooks(), searchParams]);
  const income = entries.filter(
    (entry) => entry.status === "normal" && (entry.cash > 0 || entry.inKind || isDollarIncome(entry)),
  );
  const { page, pages, items } = paginate(income, params.page, 25);

  return (
    <>
      <AccountsHeader
        current="/income"
        title="الداخل"
        intro="كل ما وصل إلى المبادرة من بيع المنتجات والتبرعات."
      />
      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-10 md:px-6 lg:grid-cols-[1fr_1.5fr]">
        <section>
          <p className="text-brand-ink/75">مجموع ما دخل الصندوق</p>
          <p className="mb-7 text-4xl font-bold tabular-nums">{formatMoney(flow.totalIn)}</p>
          <FlowBars items={flow.in} total={flow.totalIn} tone="in" empty="لم يُسجَّل أي دخل بعد." />
        </section>
        <section>
          <h2 className="mb-4 text-2xl font-bold">بالتفصيل، من الأحدث</h2>
          <LedgerList entries={items} emptyMessage="لم يُسجَّل أي دخل بعد." />
          <Pager page={page} pages={pages} hrefFor={(n) => `/income?page=${n}`} />
        </section>
      </main>
    </>
  );
}
