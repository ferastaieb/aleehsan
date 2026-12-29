import type { Metadata } from "next";

import PageHeader from "@/components/PageHeader";
import { getSite } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "نقاط البيع" };

type SalesPoint = { name: string; phone: string | null; note: string | null };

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
    return { name, phone: null, note };
  }
  const namePart = extractNote(line.slice(0, separatorIndex));
  const phonePart = extractNote(line.slice(separatorIndex + 1));
  const name = namePart.value || phonePart.value;
  return {
    name,
    phone: phonePart.value || null,
    note: phonePart.note ?? namePart.note,
  };
}

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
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
        intro="هنا تجد منتجات الإحسان. زر أقرب نقطة إليك أو اتصل بها مباشرة."
      />
      <main className="mx-auto max-w-6xl px-5 py-12 md:px-6">
        {orderedPoints.length === 0 ? (
          <p className="rounded-2xl bg-brand-ivory p-6">ستظهر نقاط البيع هنا قريباً.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {orderedPoints.map((point, index) => (
              <li
                key={`${point.name}-${index}`}
                className={`flex items-center justify-between gap-4 rounded-2xl p-5 ${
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
                {point.phone && !isStopped(point) ? (
                  <a
                    href={telHref(point.phone)}
                    className="inline-flex min-h-12 shrink-0 items-center rounded-full bg-brand-dark px-5 font-bold text-white"
                    aria-label={`اتصال بـ ${point.name}`}
                  >
                    اتصال
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
