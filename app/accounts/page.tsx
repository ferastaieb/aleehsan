import type { Metadata } from "next";
import Link from "next/link";

import AccountsHeader, { DownloadButton } from "@/components/accounts/AccountsHeader";
import FlowBars from "@/components/FlowBars";
import {
  COST_OF_SALES,
  CASH,
  DEPRECIATION_TOTAL,
  EQUIPMENT,
  FINISHED,
  PACKAGING,
  RAW,
  RECEIVABLES,
  SALES,
  SUPPLIERS,
  UNVERIFIED,
  WAGES_DUE,
  WIP,
} from "@/lib/accounting/chart";
import { round2 } from "@/lib/accounting/engine";
import { getBooks } from "@/lib/data";
import { formatDollars, formatMoney, formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "الحسابات",
  description: "من أين جاء مال المبادرة وأين ذهب، مع شجرة الحسابات كاملة وملف إكسل.",
};

const QUESTIONS = [
  {
    question: "بأي ليرة هذه الأرقام؟",
    answer:
      "كلها بالليرة السورية الجديدة، أي بعد حذف صفرين. مبلغ ١٠٠٬٠٠٠ ليرة قديمة يظهر هنا ١٬٠٠٠ ليرة.",
  },
  {
    question: "لماذا يظهر كل مبلغ مرتين في القيود؟",
    answer:
      "لأن كل عملية لها طرفان. إذا اشترينا طحيناً بـ ٦٠٠ ليرة، زاد مخزون المواد ٦٠٠ (مدين) ونقص الصندوق ٦٠٠ (دائن). بهذه الطريقة يظهر أي خطأ فوراً، لأن الطرفين يجب أن يتساويا دائماً.",
  },
  {
    question: "ما الفرق بين الصندوق والفائض؟",
    answer:
      "الصندوق هو النقود الموجودة الآن. أما الفائض فهو ما كسبته المبادرة بعد خصم التكاليف، وقد يكون جزء منه فرناً أو مواد في المخزون وليس نقوداً.",
  },
  {
    question: "ما هو العيار؟",
    answer:
      "العيار هو طبخة واحدة من الإنتاج. نجمع كلفة موادها وأجورها واستهلاك المعدات، ونقسمها على عدد القطع لنعرف كم كلّفت القطعة الواحدة.",
  },
  {
    question: "هل يمكن حذف قيد؟",
    answer:
      "لا. إذا حصل خطأ يُسجَّل قيد تصحيح يلغي أثره، ويبقى الاثنان ظاهرين في دفتر القيود.",
  },
];

export default async function AccountsPage() {
  const { state, flow } = await getBooks();
  const value = (code: string) => state.balances[code] ?? 0;
  const cash = value(CASH);
  const unverified = -value(UNVERIFIED);

  const owned = [
    { label: "صندوق الليرة", amount: cash },
    ...(state.usd > 0 ? [{ label: "صندوق الدولار", amount: state.usd, unit: "دولار" }] : []),
    { label: "أفران ومعدات", amount: round2(value(EQUIPMENT) + value(DEPRECIATION_TOTAL)) },
    {
      label: "مواد ومنتجات في المخزون",
      amount: round2(value(RAW) + value(PACKAGING) + value(WIP) + value(FINISHED)),
    },
    { label: "ثمن بضاعة لم يُقبض بعد", amount: value(RECEIVABLES) },
  ];
  const owed = round2(-(value(SUPPLIERS) + value(WAGES_DUE)));

  const stages = [
    { label: "مواد في المخزون", amount: round2(value(RAW) + value(PACKAGING)) },
    { label: "عيارات قيد العمل", amount: value(WIP) },
    { label: "أقراص جاهزة للبيع", amount: value(FINISHED) },
    { label: "تكلفة ما بيع", amount: state.activity[COST_OF_SALES] ?? 0 },
    { label: "ثمن ما بيع", amount: -(state.activity[SALES] ?? 0) },
  ];

  return (
    <>
      <AccountsHeader
        current="/accounts"
        title="أين ذهبت كل ليرة؟"
        intro="حسابات المبادرة كما هي، مشروحة لمن لا يعرف المحاسبة. ومن أراد التفاصيل يجد الشجرة كاملة وملف إكسل."
      />

      <main>
        <section className="bg-brand-lime text-brand-ink">
          <div className="mx-auto grid max-w-6xl items-end gap-x-6 gap-y-5 px-5 py-9 sm:grid-cols-[1fr_auto_1fr_auto_1.3fr] md:px-6">
            {[
              { label: "دخل", amount: flow.totalIn },
              { sign: "−" },
              { label: "خرج", amount: flow.totalOut },
              { sign: "=" },
              { label: "في صندوق الليرة الآن", amount: cash, main: true },
            ].map((part, index) =>
              part.sign ? (
                <span key={index} className="hidden text-4xl leading-none sm:block" aria-hidden="true">
                  {part.sign}
                </span>
              ) : (
                <div key={index}>
                  <p className="font-medium">{part.label}</p>
                  <p
                    className={`font-bold leading-tight tabular-nums ${
                      part.main ? "text-4xl md:text-5xl" : "text-2xl md:text-3xl"
                    }`}
                  >
                    {formatNumber(part.amount ?? 0)}
                    <span className="ms-1.5 text-base font-medium">ليرة</span>
                  </p>
                </div>
              ),
            )}
            {state.usd > 0 ? (
              <p className="sm:col-span-5">
                وفي صندوق الدولار <strong>{formatDollars(state.usd)}</strong>. تبقى
                بالدولار، وعند الحاجة تُصرَّف وتنتقل إلى صندوق الليرة ثم تُصرف منه.
              </p>
            ) : null}
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-12 px-5 py-14 md:grid-cols-2 md:px-6">
          <div>
            <h2 className="mb-6 text-3xl font-bold">من أين جاء المال؟</h2>
            <FlowBars items={flow.in} total={flow.totalIn} tone="in" empty="لم يُسجَّل أي دخل بعد." />
          </div>
          <div>
            <h2 className="mb-6 text-3xl font-bold">على ماذا صُرف؟</h2>
            <FlowBars items={flow.out} total={flow.totalOut} tone="out" empty="لم يُسجَّل أي مصروف بعد." />
          </div>
          {unverified !== 0 ? (
            <p className="rounded-2xl bg-brand-ivory p-5 md:col-span-2">
              <strong>ما معنى «قيد التدقيق»؟</strong> قبل هذا النظام كانت المبيعات
              والمصاريف اليومية تُسجَّل كرصيد واحد بلا تفصيل. وضعنا{" "}
              {formatMoney(unverified)} في حساب مستقل واضح إلى أن يُراجَع
              مصدرها. وكل عملية جديدة تُسجَّل بتفاصيلها.
            </p>
          ) : null}
        </section>

        <section className="bg-brand-dark text-white">
          <div className="mx-auto max-w-6xl px-5 py-14 md:px-6">
            <h2 className="text-3xl font-bold">ماذا تملك المبادرة اليوم؟</h2>
            <dl className="mt-7 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
              {owned.map((item) => (
                <div key={item.label}>
                  <dt className="text-white/80">{item.label}</dt>
                  <dd className="text-3xl font-bold tabular-nums">
                    {formatNumber(item.amount)}
                    {"unit" in item ? <span className="ms-1.5 text-base font-medium">{item.unit}</span> : null}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-8 border-t border-white/20 pt-5 text-white/85">
              {owed > 0
                ? `وعليها أن تدفع ${formatMoney(owed)} لموردين وعاملين.`
                : "ولا توجد عليها ديون مسجّلة."}
            </p>
          </div>
        </section>

        {state.batches.length > 0 ? (
          <section className="mx-auto max-w-6xl px-5 py-14 md:px-6">
            <h2 className="text-3xl font-bold">رحلة القرص في الحسابات</h2>
            <p className="mt-2 max-w-2xl text-brand-ink/75">
              تنتقل التكلفة مع القرص من مرحلة إلى أخرى، حتى يُباع ونعرف كم ربح.
            </p>
            <ol className="mt-7 grid gap-3 md:grid-cols-5">
              {stages.map((stage, index) => (
                <li
                  key={stage.label}
                  className={`rounded-2xl p-5 ${
                    index === stages.length - 1 ? "bg-brand-gold" : "bg-brand-ivory"
                  }`}
                >
                  <p className="text-[15px]">{stage.label}</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums">{formatNumber(stage.amount)}</p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <section className="bg-brand-ivory">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:px-6 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 className="text-3xl font-bold">تريد التفاصيل كاملة؟</h2>
              <p className="mt-3 text-brand-ink/80">
                في الملف شجرة الحسابات وكل القيود، والأرصدة فيه محسوبة
                بمعادلات يمكنك مراجعتها بنفسك.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <DownloadButton className="border border-brand-ink/15" />
                <Link
                  href="/accounts/tree"
                  className="inline-flex min-h-12 items-center rounded-full bg-brand-dark px-6 font-bold text-white"
                >
                  شجرة الحسابات
                </Link>
              </div>
            </div>
            <div className="divide-y divide-brand-ink/15 border-y border-brand-ink/15">
              {QUESTIONS.map(({ question, answer }) => (
                <details key={question}>
                  <summary className="flex min-h-14 items-center justify-between gap-4 py-3 font-bold">
                    {question}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="disclosure-arrow h-5 w-5 shrink-0 transition-transform" aria-hidden="true">
                      <path d="m15 6-6 6 6 6" />
                    </svg>
                  </summary>
                  <p className="pb-5 text-brand-ink/80">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
