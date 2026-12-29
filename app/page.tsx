/* eslint-disable @next/next/no-img-element */
import Link from "next/link";

import FloatingQuickActions from "@/components/FloatingQuickActions";
import FlowBars from "@/components/FlowBars";
import Gallery from "@/components/Gallery";
import StampDisc from "@/components/StampDisc";
import { CASH } from "@/lib/accounting/chart";
import { PHONE_HREF } from "@/lib/contact";
import { getBooks, getSite, piecesSold } from "@/lib/data";
import { formatMonth } from "@/lib/employees";
import { formatDollars, formatMoney, formatNumber, formatPercent, formatWhole } from "@/lib/format";

export const dynamic = "force-dynamic";

const JOURNEY = [
  { title: "نشتري المواد", text: "طحين وسمن وسكر ومواد تغليف." },
  { title: "تصنعه أيدٍ محتاجة للعمل", text: "أجر مقابل العمل للأرامل والعائلات المحتاجة." },
  { title: "تشتريه من أقرب نقطة بيع", text: "بسعر ثابت، ولك أن تزيد عليه إن أحببت." },
  { title: "يعود الربح عملاً جديداً", text: "كل الربح لمشاريع تشغّل عائلات أخرى." },
];

const PRINCIPLES = [
  "كل الربح للأرامل والأيتام",
  "كل ليرة مسجّلة ومنشورة",
];

const SPENDING = [
  {
    title: "على ماذا نصرف؟",
    allowed: true,
    items: ["مواد الأقراص وتغليفها", "الأفران والأدوات", "أجر كل من يعمل، من الخلطة إلى التنظيم"],
  },
  {
    title: "على ماذا لا نصرف؟",
    allowed: false,
    items: ["راتب لشخص لا يعمل", "رسوم إدارية", "نسبة تُقتطع من الأرباح"],
  },
];

export default async function Home() {
  const [{ settings, gallery, products }, { state, flow, entries }] =
    await Promise.all([getSite(), getBooks()]);

  const progress = Math.min(100, Math.max(0, settings.progress_percent));
  const sold = products.reduce((sum, product) => sum + piecesSold(product, state), 0);
  const latest = [settings.updated_at.slice(0, 10), entries[0]?.date ?? ""].sort().at(-1);

  const stats = [
    { label: "عائلات مستفيدة", value: settings.families_supported },
    { label: "مشاريع أُطلقت", value: settings.projects_launched },
    { label: "قطعة بيعت", value: sold },
    { label: "زائر للموقع", value: settings.visitors_count },
  ];

  return (
    <>
      <header className="relative overflow-hidden bg-brand-dark text-white">
        <div className="mx-auto grid max-w-6xl items-center px-5 pb-12 pt-8 md:min-h-[600px] md:grid-cols-[1.15fr_1fr] md:px-6 md:py-14">
          <div className="relative z-10">
            <img src="/logo.png" alt="الإحسان" width={500} height={500} className="-mb-8 -ms-8 -mt-10 h-48 w-48 md:hidden" />
            <h1 className="text-[2.4rem] font-bold leading-[1.3] sm:text-5xl md:text-6xl">
              شكراً لأنك شريك في الخير
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/85">
              بشرائك لقرص المحبة، أنت لم تُمتع نفسك فقط، بل بنيت مستقبلاً
              لغيرك. أرباح هذا المشروع وأي مبلغ إضافي تبني مشاريع أخرى لتشغيل
              الأرامل والأيتام.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/accounts"
                className="inline-flex min-h-13 items-center rounded-full bg-brand-lime px-7 text-lg font-bold text-brand-ink hover:bg-white"
              >
                أين تذهب الأموال؟
              </Link>
              <a
                href={PHONE_HREF}
                className="inline-flex min-h-13 items-center rounded-full border-2 border-white/40 px-7 text-lg font-bold hover:border-white"
              >
                للتبرع أو الطلب
              </a>
            </div>
          </div>
          <StampDisc className="pointer-events-none -mb-52 mt-10 w-[115%] max-w-none justify-self-center md:-my-40 md:w-[620px] md:justify-self-start md:rtl:-ms-10 lg:w-[700px]" />
        </div>
      </header>

      <main>
        <section className="relative bg-brand-lime text-brand-ink">
          <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-6 px-5 py-8 md:grid-cols-4 md:px-6">
            {stats.map((stat) => (
              <div key={stat.label} className="flex flex-col-reverse">
                <dt className="font-medium">{stat.label}</dt>
                <dd className="text-4xl font-bold leading-tight tabular-nums">{formatWhole(stat.value)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16 md:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-4xl font-bold">في الصندوق الآن {formatMoney(state.balances[CASH] ?? 0)}
                {state.usd > 0 ? ` و${formatDollars(state.usd)}` : ""}
              </h2>
              <p className="mt-2 text-brand-ink/75">
                دخل {formatNumber(flow.totalIn)} وخرج {formatNumber(flow.totalOut)}، بالليرة السورية الجديدة
                {latest ? `. آخر تحديث: ${formatMonth(latest.slice(0, 7))}.` : "."}
              </p>
            </div>
            <Link
              href="/accounts"
              className="inline-flex min-h-12 items-center rounded-full bg-brand-dark px-6 font-bold text-white"
            >
              كل الحسابات
            </Link>
          </div>
          <div className="mt-9 grid gap-12 md:grid-cols-2">
            <div>
              <h3 className="mb-5 text-xl font-bold">من أين جاء؟</h3>
              <FlowBars items={flow.in} total={flow.totalIn} tone="in" empty="لم يُسجَّل أي دخل بعد." />
            </div>
            <div>
              <h3 className="mb-5 text-xl font-bold">على ماذا صُرف؟</h3>
              <FlowBars items={flow.out} total={flow.totalOut} tone="out" empty="لم يُسجَّل أي مصروف بعد." />
            </div>
          </div>
        </section>

        <section className="bg-brand-ivory">
          <div className="mx-auto max-w-6xl px-5 py-16 md:px-6">
            <h2 className="text-4xl font-bold">كيف يصير القرص مشروعاً؟</h2>
            <ol className="mt-9 grid gap-8 md:grid-cols-4 md:gap-6">
              {JOURNEY.map((step) => (
                <li key={step.title} className="flex gap-4 md:block">
                  <StampDisc className="h-14 w-14 shrink-0 md:mb-4 md:h-16 md:w-16" />
                  <div>
                    <h3 className="text-xl font-bold leading-snug">{step.title}</h3>
                    <p className="mt-1 text-brand-ink/75">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="bg-brand-dark text-white">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-[1.5fr_1fr] md:px-6">
            <div>
              <p className="text-white/80">المشروع الحالي</p>
              <h2 className="mt-1 text-4xl font-bold">{settings.project_title}</h2>
              <div className="mt-7 flex items-baseline justify-between gap-4">
                <span>{progress >= 100 ? "اكتمل" : "نسبة الإنجاز"}</span>
                <strong className="text-3xl tabular-nums text-brand-lime">{formatPercent(progress)}</strong>
              </div>
              <div
                className="mt-2 h-4 overflow-hidden rounded-full bg-white/15"
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="نسبة إنجاز المشروع الحالي"
              >
                <div className="h-full rounded-full bg-brand-lime" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-5 max-w-xl text-white/85">
                {settings.remaining_amount > 0
                  ? `بقي لإتمامه ${formatMoney(settings.remaining_amount)}.`
                  : "هدفنا التالي مشروع مستقل ذاتياً، يستمر في تشغيل العائلات دون الحاجة لدعم دائم."}
              </p>
            </div>
            <ul className="divide-y divide-white/20 border-y border-white/20 self-center text-lg font-medium">
              {PRINCIPLES.map((principle) => (
                <li key={principle} className="py-4">{principle}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className="bg-brand-ivory">
          <div className="mx-auto max-w-6xl px-5 py-16 md:px-6">
            <h2 className="text-4xl font-bold">أولويتنا تشغيل الأرامل والأيتام</h2>
            <p className="mt-3 max-w-2xl text-lg text-brand-ink/80">
              لذلك نصرف فقط على ما يحتاجه العمل ليستمر، وكل الربح يعود لتشغيلهم.
            </p>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {SPENDING.map((group) => (
                <div key={group.title} className="rounded-2xl bg-white p-6">
                  <h3 className="text-xl font-bold">{group.title}</h3>
                  <ul className="mt-4 grid gap-3 text-lg">
                    {group.items.map((item) => (
                      <li key={item} className="flex items-start gap-3">
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${
                            group.allowed ? "bg-brand-lime text-brand-ink" : "bg-brand-sand text-brand-ink"
                          }`}
                        >
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <path d={group.allowed ? "M5 13l4 4L19 7" : "M6 6l12 12M18 6L6 18"} />
                          </svg>
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <Link
              href="/expenses"
              className="mt-7 inline-flex min-h-12 items-center rounded-full bg-brand-dark px-6 font-bold text-white"
            >
              شاهد كل المصاريف
            </Link>
          </div>
        </section>

        {gallery.length > 0 ? (
          <section className="mx-auto max-w-6xl px-5 py-16 md:px-6">
            <h2 className="mb-8 text-4xl font-bold">من الميدان</h2>
            <Gallery items={gallery} />
          </section>
        ) : null}
      </main>
      <FloatingQuickActions />
    </>
  );
}
