import type { EntryLine } from "@/lib/accounting/types";
import { formatDollars, formatNumber } from "@/lib/format";

type EntryLinesProps = {
  lines: EntryLine[];
  names: Map<string, string>;
  /** Set when dollars moved. */
  usd?: number;
  rate?: number;
};

/** An entry's two sides, in the way accountants read them. */
export default function EntryLines({ lines, names, usd, rate }: EntryLinesProps) {
  if (lines.length === 0) {
    return (
      <p className="text-sm text-brand-ink/70">
        مساهمة مسجّلة بلا قيمة مالية، فلا تغيّر أي حساب.
      </p>
    );
  }
  return (
    <>
    <table className="w-full text-[15px]">
      <thead className="text-sm text-brand-ink/65">
        <tr>
          <th className="py-1 text-start font-medium">الحساب</th>
          <th className="w-24 py-1 text-end font-medium">مدين</th>
          <th className="w-24 py-1 text-end font-medium">دائن</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line, index) => (
          <tr key={index} className="border-t border-brand-sand">
            <td className={`py-1.5 ${line.credit > 0 ? "ps-5" : ""}`}>
              {names.get(line.account) ?? line.account}
            </td>
            <td className="py-1.5 text-end tabular-nums">
              {line.debit > 0 ? formatNumber(line.debit) : ""}
            </td>
            <td className="py-1.5 text-end tabular-nums">
              {line.credit > 0 ? formatNumber(line.credit) : ""}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    {usd ? (
      <p className="mt-2 text-[15px] text-brand-ink/75">
        {usd > 0 ? "دخل" : "خرج"} {formatDollars(Math.abs(usd))}
        {rate ? `، سعر الدولار ${formatNumber(rate)} ليرة` : ""}
      </p>
    ) : null}
    </>
  );
}
