import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import AccountTree from "@/components/accounts/AccountTree";
import EntryLines from "@/components/accounts/EntryLines";
import Pager, { paginate } from "@/components/Pager";
import {
  BASE_TEMPLATES,
  CASH,
  CASH_USD,
  FINISHED,
  PACKAGING,
  RAW,
  RECEIVABLES,
  SUPPLIERS,
  UNVERIFIED,
  WAGES_DUE,
  WIP,
  fullChart,
  naturalSign,
} from "@/lib/accounting/chart";
import { operationContext } from "@/lib/accounting/context";
import { buildTree, computeState, ledgerAt, round2 } from "@/lib/accounting/engine";
import { KIND_LABELS } from "@/lib/accounting/operations";
import type { Account, Entry, Ledger, LedgerState } from "@/lib/accounting/types";
import { isAdmin } from "@/lib/auth";
import { loadLedger, loadPayroll, loadStore } from "@/lib/db";
import { formatDay, isDateOnly, todayInSyria } from "@/lib/employees";
import { formatDollars, formatMoney, formatNumber, formatPieces, formatWhole } from "@/lib/format";

import AdminHeader from "../AdminHeader";
import JournalForm from "./JournalForm";
import SimpleDesk from "./SimpleDesk";
import { AddAccountForm, CancelEntryButton, SettingsForm } from "./SmallForms";
import { inputClass, secondaryButton } from "./ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "المحاسبة", robots: { index: false } };

const TABS = [
  { id: "simple", label: "خطوات بسيطة" },
  { id: "journal", label: "قيد محاسبي" },
  { id: "entries", label: "سجل القيود" },
  { id: "accounts", label: "الحسابات" },
  { id: "batches", label: "العيارات والمخزون" },
  { id: "settings", label: "الإعدادات" },
] as const;

type PageProps = {
  searchParams: Promise<{ tab?: string; page?: string; account?: string; q?: string; to?: string }>;
};

export default async function AccountingPage({ searchParams }: PageProps) {
  if (!(await isAdmin())) {
    redirect(`/admin?next=${encodeURIComponent("/admin/accounting")}`);
  }

  const params = await searchParams;
  const tab = TABS.find((item) => item.id === params.tab)?.id ?? "simple";
  const [ledger, store] = await Promise.all([loadLedger(), loadStore()]);
  const employees = tab === "simple" ? (await loadPayroll()).employees : [];
  const today = todayInSyria();
  // A past day can be chosen where balances are read, not where work is recorded.
  const asOf =
    (tab === "accounts" || tab === "entries") && isDateOnly(params.to) && params.to < today
      ? params.to
      : null;
  const shown = asOf ? ledgerAt(ledger, asOf) : ledger;
  const state = computeState(shown);
  const chart = fullChart(ledger.accounts);
  const value = (code: string) => state.balances[code] ?? 0;

  const figures = [
    { label: "صندوق الليرة", amount: value(CASH) },
    { label: "صندوق الدولار ($)", amount: state.usd },
    { label: "المخزون", amount: round2(value(RAW) + value(PACKAGING) + value(WIP) + value(FINISHED)) },
    { label: "لنا على الزبائن", amount: value(RECEIVABLES), href: "/admin/customers" },
    { label: "علينا للموردين والعاملين", amount: round2(-(value(SUPPLIERS) + value(WAGES_DUE))) },
  ];

  return (
    <>
      <AdminHeader
        current="/admin/accounting"
        title="المحاسبة"
        intro="سجّل ما حدث بكلمات عادية، والنظام يكتب القيد المحاسبي عنك. كل المبالغ بالليرة السورية الجديدة: احذف صفرين من السعر القديم."
      />
      <div className="bg-brand-lime">
        {asOf ? (
          <p className="mx-auto max-w-5xl px-5 pt-5 font-bold md:px-6">
            الأرصدة في نهاية يوم {formatDay(asOf)}
          </p>
        ) : null}
        <dl className="mx-auto grid max-w-5xl grid-cols-2 gap-x-6 gap-y-4 px-5 py-5 md:grid-cols-5 md:px-6">
          {figures.map((figure) => (
            <div key={figure.label}>
              <dt className="text-[15px]">
                {figure.href ? (
                  <Link href={figure.href} className="underline underline-offset-4">{figure.label}</Link>
                ) : (
                  figure.label
                )}
              </dt>
              <dd className="text-2xl font-bold tabular-nums">{formatNumber(figure.amount)}</dd>
            </div>
          ))}
        </dl>
      </div>

      <main className="mx-auto max-w-5xl px-5 py-8 md:px-6">
        <nav aria-label="أدوات المحاسبة" className="mb-8 flex flex-wrap gap-2 border-b border-brand-sand pb-5">
          {TABS.map((item) => (
            <Link
              key={item.id}
              href={`/admin/accounting?tab=${item.id}`}
              aria-current={item.id === tab ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full px-4 font-medium ${
                item.id === tab ? "bg-brand-dark text-white" : "bg-brand-ivory hover:bg-brand-sand"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {tab === "simple" ? (
          <>
            {value(UNVERIFIED) !== 0 ? (
              <p className="mb-6 rounded-xl border border-brand-gold bg-[#fff6e3] px-5 py-4">
                <strong>راجع الرصيد الافتتاحي.</strong>{" "}
                {formatMoney(-value(UNVERIFIED))} من الأرصدة السابقة لم يُفصَّل
                مصدرها. عُدّ الصندوق واختر «مطابقة صندوق الليرة» و«مطابقة صندوق الدولار»، ثم «جرد البضاعة
                الموجودة»، وأخيراً «اعتماد الأرصدة السابقة».
              </p>
            ) : null}
            <SimpleDesk
              context={operationContext(ledger, store.products, today, employees)}
              accountNames={chart.map((item) => [item.code, item.name])}
            />
          </>
        ) : null}

        {tab === "journal" ? (
          <JournalForm
            today={today}
            accounts={chart
              .filter((item) => item.parent === null)
              .map((section) => ({
                section: section.name,
                items: chart
                  .filter((item) => !item.group && item.code[0] === section.code)
                  .map(({ code, name }) => ({ code, name })),
              }))}
            templates={[...ledger.templates, ...BASE_TEMPLATES]}
          />
        ) : null}

        {tab === "entries" ? (
          <EntriesTab ledger={shown} chart={chart} params={params} asOf={asOf} today={today} />
        ) : null}

        {tab === "accounts" ? (
          <div className="grid gap-8">
            <form className="rounded-2xl bg-brand-ivory p-5 md:p-7">
              <input type="hidden" name="tab" value="accounts" />
              <label htmlFor="balances-to" className="mb-2 block text-lg font-bold">
                الأرصدة من البداية حتى تاريخ
              </label>
              <div className="flex flex-wrap gap-3">
                <div className="w-full sm:w-56">
                  <input
                    key={asOf ?? today}
                    id="balances-to"
                    name="to"
                    type="date"
                    required
                    max={today}
                    defaultValue={asOf ?? today}
                    className={inputClass}
                  />
                </div>
                <button type="submit" className={secondaryButton}>عرض</button>
                {asOf ? (
                  <Link href="/admin/accounting?tab=accounts" className={secondaryButton}>
                    أرصدة اليوم
                  </Link>
                ) : null}
              </div>
              <p className="mt-3 text-[15px] text-brand-ink/75">
                تدخل كل الحركات المؤرخة في ذلك اليوم أو قبله، ولا يدخل ما أُلغي بقيد تصحيح.
              </p>
            </form>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-brand-ink/75">اضغط أي حساب لترى كشف حركته.</p>
              <a href="/admin/accounting/export" download className={secondaryButton}>
                تنزيل إكسل مع الأسماء والملاحظات
              </a>
            </div>
            <AccountTree
              nodes={buildTree(chart, state)}
              usd={state.usd}
              entriesHref={`/admin/accounting?tab=entries${asOf ? `&to=${asOf}` : ""}&account=`}
            />
            <AddAccountForm
              groups={chart
                .filter((item) => item.group)
                .map(({ code, name, parent }) => ({ code, name: parent ? `— ${name}` : name }))}
            />
          </div>
        ) : null}

        {tab === "batches" ? <BatchesTab state={state} products={store.products} /> : null}

        {tab === "settings" ? (
          <SettingsForm
            rate={ledger.settings.depreciation_rate}
            batches={ledger.settings.batches_per_year}
          />
        ) : null}
      </main>
    </>
  );
}

function EntriesTab({
  ledger,
  chart,
  params,
  asOf,
  today,
}: {
  ledger: Ledger;
  chart: Account[];
  params: { page?: string; account?: string; q?: string };
  asOf: string | null;
  today: string;
}) {
  const names = new Map(chart.map((item) => [item.code, item.name]));
  const account = chart.find((item) => item.code === params.account);
  const query = params.q?.trim() ?? "";

  const inDollars = account?.code === CASH_USD;

  // The running balance is worked out over every entry, before filtering.
  const running = new Map<number, number>();
  let matches: Entry[] = ledger.entries;
  if (account) {
    matches = matches.filter((entry) => entry.lines.some((line) => line.account === account.code));
    let sum = 0;
    for (const entry of matches) {
      if (inDollars) sum += entry.usd ?? 0;
      for (const line of entry.lines) {
        if (!inDollars && line.account === account.code) {
          sum += (line.debit - line.credit) * naturalSign(account.type);
        }
      }
      running.set(entry.id, round2(sum));
    }
  }
  if (query) {
    matches = matches.filter((entry) =>
      [String(entry.id), entry.memo, entry.party ?? "", entry.note ?? ""].some((text) =>
        text.includes(query),
      ),
    );
  }
  const { page, pages, items } = paginate([...matches].reverse(), params.page, 25);
  const hrefFor = (target: number) =>
    `/admin/accounting?${new URLSearchParams({
      tab: "entries",
      ...(account ? { account: account.code } : {}),
      ...(query ? { q: query } : {}),
      ...(asOf ? { to: asOf } : {}),
      page: String(target),
    })}`;

  return (
    <>
      <form className="mb-6 flex flex-wrap gap-3" role="search">
        <input type="hidden" name="tab" value="entries" />
        <select
          name="account"
          aria-label="الحساب"
          defaultValue={account?.code ?? ""}
          className="min-h-12 rounded-xl border border-brand-ink/25 bg-white px-4 max-md:w-full"
        >
          <option value="">كل الحسابات</option>
          {chart
            .filter((item) => !item.group)
            .map((item) => (
              <option key={item.code} value={item.code}>{item.name}</option>
            ))}
        </select>
        <input
          name="q"
          type="search"
          defaultValue={query}
          aria-label="بحث"
          placeholder="ابحث بالاسم أو البيان أو رقم القيد"
          className="min-h-12 min-w-0 flex-1 basis-56 rounded-xl border border-brand-ink/25 px-4"
        />
        <label className="flex items-center gap-2 max-md:w-full">
          <span className="shrink-0">حتى تاريخ</span>
          <input
            key={asOf ?? today}
            name="to"
            type="date"
            max={today}
            defaultValue={asOf ?? today}
            className="min-h-12 min-w-0 flex-1 rounded-xl border border-brand-ink/25 bg-white px-4"
          />
        </label>
        <button type="submit" className={secondaryButton}>عرض</button>
      </form>
      <p className="mb-4 text-brand-ink/75">
        {account ? `كشف حساب «${account.name}». ` : ""}العدد: {formatWhole(matches.length)}
        {asOf ? `، حتى ${formatDay(asOf)}، دون القيود الملغاة` : ""}
      </p>
      <ol className="grid gap-4">
        {items.map((entry) => (
          <li
            key={entry.id}
            className={`rounded-2xl border border-brand-sand p-4 md:p-5 ${
              entry.reversed_by !== undefined ? "bg-brand-ivory" : ""
            }`}
          >
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className="font-bold">
                {entry.id}. {entry.memo}
              </h2>
              <p className="text-sm text-brand-ink/75">
                {formatDay(entry.date)} · {KIND_LABELS[entry.kind]}
              </p>
            </div>
            {entry.party || entry.note ? (
              <p className="mb-2 text-[15px] text-brand-ink/80">
                {[entry.party && `الاسم: ${entry.party}`, entry.note && `ملاحظة: ${entry.note}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
            <EntryLines lines={entry.lines} names={names} usd={entry.usd} rate={entry.rate} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              {running.has(entry.id) ? (
                <p className="tabular-nums">الرصيد بعد القيد: <strong>{(inDollars ? formatDollars : formatNumber)(running.get(entry.id) ?? 0)}</strong></p>
              ) : (
                <span />
              )}
              {entry.reversed_by !== undefined ? (
                <p className="font-medium text-brand-crust">أُلغي بالقيد {entry.reversed_by}</p>
              ) : entry.kind === "salary" ? (
                <Link href="/admin/employees#payments" className="font-medium underline underline-offset-4">
                  تعديل من صفحة الموظفين
                </Link>
              ) : entry.kind !== "reversal" ? (
                <CancelEntryButton id={entry.id} memo={entry.memo} />
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {items.length === 0 ? <p className="rounded-2xl bg-brand-ivory p-6">لا توجد قيود مطابقة.</p> : null}
      <Pager page={page} pages={pages} hrefFor={hrefFor} />
    </>
  );
}

function BatchesTab({
  state,
  products,
}: {
  state: LedgerState;
  products: { id: number; name: string }[];
}) {
  const batches = state.batches.filter((batch) => batch.status !== "cancelled").reverse();
  const stock = products
    .map((product) => ({ ...product, ...(state.stock[product.id] ?? { qty: 0, cost: 0, sold: 0 }) }))
    .filter((item) => item.qty !== 0 || item.sold !== 0);

  return (
    <div className="grid gap-10">
      <section>
        <h2 className="mb-4 text-2xl font-bold">المنتجات الجاهزة</h2>
        {stock.length === 0 ? (
          <p className="rounded-2xl bg-brand-ivory p-6">
            لا توجد قطع مسجّلة. أنهِ عياراً أو سجّل الموجود من «جرد البضاعة الموجودة».
          </p>
        ) : (
          <ul className="divide-y divide-brand-sand rounded-2xl border border-brand-sand">
            {stock.map((item) => (
              <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-6 px-5 py-4">
                <span className="font-bold">{item.name}</span>
                <span className="tabular-nums">
                  {formatPieces(item.qty)}
                  {item.qty > 0 ? `، كلفة الواحدة ${formatMoney(round2(item.cost / item.qty))}` : ""}
                  {`، بيع ${formatWhole(item.sold)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="mb-4 text-2xl font-bold">كل العيارات</h2>
        {batches.length === 0 ? (
          <p className="rounded-2xl bg-brand-ivory p-6">لم يبدأ أي عيار بعد.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {batches.map((batch) => (
              <li key={batch.id} className="rounded-2xl border border-brand-sand p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-lg font-bold">{batch.name}</h3>
                  <span className={batch.status === "open" ? "font-bold text-brand-crust" : "text-brand-ink/70"}>
                    {batch.status === "open" ? "قيد العمل" : "منتهٍ"}
                  </span>
                </div>
                <p className="text-brand-ink/75">{batch.product_name}، بدأ {formatDay(batch.started_on)}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 tabular-nums">
                  {[
                    ["مواد أولية", batch.parts.raw],
                    ["تغليف", batch.parts.packaging],
                    ["أجور", batch.parts.wages],
                    ["استهلاك معدات", batch.parts.equipment],
                  ].map(([label, amount]) => (
                    <div key={label} className="flex justify-between gap-2">
                      <dt>{label}</dt>
                      <dd>{formatNumber(Number(amount))}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 border-t border-brand-sand pt-3 font-bold tabular-nums">
                  التكلفة {formatMoney(batch.cost)}
                  {batch.pieces > 0
                    ? `، أي ${formatMoney(round2(batch.cost / batch.pieces))} لكل قطعة من ${formatWhole(batch.pieces)}`
                    : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
