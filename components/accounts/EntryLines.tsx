import type { EntryLine } from "@/lib/accounting/types";
import { formatNumber } from "@/lib/format";

type EntryLinesProps = {
  lines: EntryLine[];
  names: Map<string, string>;
};

/** An entry's two sides, in the way accountants read them. */
export default function EntryLines({ lines, names }: EntryLinesProps) {
  if (lines.length === 0) {
    return (
      <p className="text-sm text-brand-ink/70">
        مساهمة مسجّلة بلا قيمة مالية، فلا تغيّر أي حساب.
      </p>
    );
  }
  return (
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
  );
}
