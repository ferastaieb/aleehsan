import type { Metadata } from "next";

import PageHeader from "@/components/PageHeader";
import { whatsappHref } from "@/lib/contact";
import { getSite } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "نقاط البيع" };

type SalesPoint = { name: string; phone: string | null; link: string | null; note: string | null };

// A trailing "(...)" anywhere on the line is a status note, e.g.
// "ماركت البشير | 0912345678 (متوقف حالياً)" — shown as a badge.
function extractNote(text: string): { value: string; note: string | null } {
  const match = text.match(/^(.*?)\s*[(（]([^()（）]+)[)）]\s*$/);
  if (!match) {
    return { value: text.trim(), note: null };
  }
  return { value: match[1].trim(), note: match[2].trim() || null };
}

function parseSalesPoint(line: string): SalesPoint {
  const separatorIndex = line.indexOf("|");
  if (separatorIndex === -1) {
    const { value: name, note } = extractNote(line);
    return { name, phone: null, link: null, note };
  }
  const namePart = extractNote(line.slice(0, separatorIndex));
  const phonePart = extractNote(line.slice(separatorIndex + 1));
  const name = namePart.value || phonePart.value;
  const isLink = /^https?:\/\//i.test(phonePart.value);
  return {
    name,
    phone: isLink ? null : phonePart.value || null,
    link: isLink ? phonePart.value : null,
    note: phonePart.note ?? namePart.note,
  };
}

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

const buttonClass = "inline-flex min-h-12 items-center gap-2 rounded-full px-5 font-bold";

function ContactButtons({ point }: { point: SalesPoint }) {
  const whatsapp = point.phone ? whatsappHref(point.phone) : null;
  if (!point.phone && !point.link) return null;
  return (
    <div className="flex shrink-0 flex-wrap gap-2">
      {whatsapp ? (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className={`${buttonClass} bg-brand-lime text-brand-ink`}
          aria-label={`واتساب ${point.name}`}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3.5 20.5l1.3-4.3a8.5 8.5 0 1 1 3.2 3.1z" />
            <path d="M9 8.5c0 3.6 2.9 6.5 6.5 6.5l1-1.8-2.2-1.1-1 1a5 5 0 0 1-2.4-2.4l1-1L10.8 7.5z" />
          </svg>
          واتساب
        </a>
      ) : null}
      {point.phone ? (
        <a
          href={telHref(point.phone)}
          className={`${buttonClass} bg-brand-dark text-white`}
          aria-label={`اتصال بـ ${point.name}`}
        >
          اتصال
        </a>
      ) : null}
      {point.link ? (
        <a
          href={point.link}
          target="_blank"
          rel="noopener noreferrer"
          className={`${buttonClass} bg-brand-dark text-white`}
          aria-label={`تحميل تطبيق ${point.name}`}
        >
          تحميل التطبيق
        </a>
      ) : null}
    </div>
  );
}

export default async function PartnersPage() {
  const { settings } = await getSite();

  const salesPoints: SalesPoint[] = settings.sales_points
    ? settings.sales_points
      .split("\n")
      // The pin typed before each name repeats what the page already says.
      .map((point) => point.replace(/^\s*📌/u, "").trim())
      .filter(Boolean)
      .map(parseSalesPoint)
      .filter((point) => point.name.length > 0)
    : [];

  // Stopped points (note contains متوقف) go to the end, dimmed.
  const isStopped = (point: SalesPoint) =>
    point.note !== null && point.note.includes("متوقف");
  const orderedPoints = [...salesPoints].sort(
    (first, second) => Number(isStopped(first)) - Number(isStopped(second)),
  );

  return (
    <>
      <PageHeader
        title="نقاط البيع"
        intro="هنا تجد منتجات الإحسان. زر أقرب نقطة إليك أو تواصل معها مباشرة."
      />
      <main className="mx-auto max-w-6xl px-5 py-12 md:px-6">
        {orderedPoints.length === 0 ? (
          <p className="rounded-2xl bg-brand-ivory p-6">ستظهر نقاط البيع هنا قريباً.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {orderedPoints.map((point, index) => (
              <li
                key={`${point.name}-${index}`}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5 ${
                  isStopped(point)
                    ? "border border-brand-sand text-brand-ink/70"
                    : "bg-brand-ivory"
                }`}
              >
                <div>
                  <h2 className="text-lg font-bold leading-snug">{point.name}</h2>
                  {point.note ? (
                    <p className="mt-1 text-[15px] font-medium text-brand-crust">{point.note}</p>
                  ) : null}
                </div>
                {!isStopped(point) ? <ContactButtons point={point} /> : null}
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
