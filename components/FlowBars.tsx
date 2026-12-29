import type { FlowItem } from "@/lib/accounting/public";
import { formatMoney, formatPercent } from "@/lib/format";

type FlowBarsProps = {
  items: FlowItem[];
  total: number;
  tone: "in" | "out";
  empty: string;
};

/** Labelled bars: each one's share of the total. */
export default function FlowBars({ items, total, tone, empty }: FlowBarsProps) {
  if (items.length === 0) {
    return <p className="text-[15px] text-brand-ink/70">{empty}</p>;
  }
  return (
    <ul className="grid gap-4">
      {items.map((item) => {
        const share = total > 0 ? (item.amount / total) * 100 : 0;
        return (
          <li key={item.label}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="font-medium">{item.label}</span>
              <span className="tabular-nums">
                <strong>{formatMoney(item.amount)}</strong>
                <span className="ms-2 text-sm text-brand-ink/65">
                  {share > 0 && share < 1 ? "أقل من ١٪" : formatPercent(share)}
                </span>
              </span>
            </div>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-brand-ink/10">
              <div
                className={`h-full rounded-full ${tone === "in" ? "bg-[#7fae1f]" : "bg-brand-gold"}`}
                style={{ width: `${Math.max(share, 1)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
