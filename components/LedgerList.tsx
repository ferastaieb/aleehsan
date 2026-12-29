import type { PublicEntry } from "@/lib/accounting/public";
import { formatDay } from "@/lib/employees";
import { formatDollars, formatMoney } from "@/lib/format";

type LedgerListProps = {
  entries: PublicEntry[];
  emptyMessage: string;
};

/** Money in or out as a plain dated list. */
export default function LedgerList({ entries, emptyMessage }: LedgerListProps) {
  if (entries.length === 0) {
    return (
      <p className="rounded-2xl bg-brand-ivory p-6 text-brand-ink/75">{emptyMessage}</p>
    );
  }
  return (
    <ul className="divide-y divide-brand-sand rounded-2xl border border-brand-sand">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-4 md:px-6"
        >
          <div className="min-w-0 flex-1 basis-56">
            <p className="font-medium">{entry.memo}</p>
            <p className="text-sm text-brand-ink/65">{formatDay(entry.date)}</p>
          </div>
          <p className="text-lg font-bold tabular-nums">
            {entry.cash === 0 && entry.usd ? (
              formatDollars(Math.abs(entry.usd))
            ) : entry.cash === 0 ? (
              <span className="text-[15px] font-medium text-brand-ink/70">مساهمة غير نقدية</span>
            ) : (
              formatMoney(Math.abs(entry.cash))
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
