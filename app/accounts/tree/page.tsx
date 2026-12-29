import type { Metadata } from "next";

import AccountsHeader from "@/components/accounts/AccountsHeader";
import AccountTree from "@/components/accounts/AccountTree";
import { openSurplus } from "@/lib/accounting/engine";
import { getBooks } from "@/lib/data";
import { formatMoney, formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "شجرة الحسابات" };

export default async function AccountTreePage() {
  const { tree, state } = await getBooks();
  const [assets, liabilities, equity] = tree.map((node) => node.balance);
  const surplus = openSurplus(state);

  return (
    <>
      <AccountsHeader
        current="/accounts/tree"
        title="شجرة الحسابات"
        intro="كل حساب ورصيده وشرحه بجملة واحدة. اضغط أي حساب لترى القيود المسجّلة عليه."
      />
      <main className="mx-auto max-w-5xl px-5 py-10 md:px-6">
        <div className="mb-8 rounded-2xl bg-brand-lime p-5 md:p-6">
          <p className="font-bold">الحسابات متوازنة: ما نملكه يساوي مصدره.</p>
          <p className="mt-1 tabular-nums">
            الأصول {formatNumber(assets)} = الالتزامات {formatNumber(liabilities)} +
            الأموال المتراكمة {formatNumber(equity)}{" "}
            {surplus >= 0
              ? `+ فائض الفترة ${formatNumber(surplus)}`
              : `− عجز الفترة ${formatNumber(-surplus)}`}
          </p>
          <p className="mt-2 text-[15px]">
            {surplus >= 0
              ? `فائض الفترة هو الإيرادات بعد خصم المصروفات: ${formatMoney(surplus)}.`
              : `زادت المصروفات المفصّلة على الإيرادات المفصّلة بمقدار ${formatMoney(-surplus)}.`}
          </p>
        </div>
        <AccountTree nodes={tree} entriesHref="/accounts/journal?account=" usd={state.usd} />
      </main>
    </>
  );
}
