import type { DetailEntry, SalaryPayment } from "../types";
import {
  CASH,
  COST_OF_SALES,
  DONATIONS_CASH,
  DONATIONS_IN_KIND,
  EQUIPMENT,
  OTHER_EXPENSES,
  SALES,
  UNVERIFIED,
} from "./chart";
import { addEntry, emptyLedger, round2 } from "./engine";
import type { EntryDraft, EntryLine, Ledger } from "./types";

const EQUIPMENT_WORDS = /فرن|غاز|أدوات|ادوات|معدات|ماكينة|عجانة|خلاط|قاعدة|قالب|براد/;

const pair = (debit: string, credit: string, amount: number): EntryLine[] => [
  { account: debit, debit: amount, credit: 0 },
  { account: credit, debit: 0, credit: amount },
];

function dayInSyria(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Damascus" }).format(
    new Date(iso),
  );
}

export function salaryMemo(monthLabel: string) {
  return `أجور العاملين – ${monthLabel}`;
}

function fromDetail(detail: DetailEntry): EntryDraft {
  const amount = round2(detail.amount ?? 0);
  const base = {
    date: dayInSyria(detail.created_at),
    memo: detail.description,
    kind: "migrated" as const,
    ref: `detail:${detail.id}`,
  };
  if (amount <= 0) return { ...base, lines: [] };
  switch (detail.kind) {
    case "in-kind":
      return { ...base, lines: pair(OTHER_EXPENSES, DONATIONS_IN_KIND, amount) };
    case "expense":
      return {
        ...base,
        lines: pair(
          EQUIPMENT_WORDS.test(detail.description) ? EQUIPMENT : OTHER_EXPENSES,
          CASH,
          amount,
        ),
      };
    default:
      return {
        ...base,
        lines: pair(
          CASH,
          detail.kind === "donation" || detail.description.includes("تبرع")
            ? DONATIONS_CASH
            : SALES,
          amount,
        ),
      };
  }
}

/**
 * First set of books, built from the payments recorded before the accounting
 * system existed. Those records do not explain where all the money came from,
 * so the gap up to the balance the site was publishing goes to an account that
 * says exactly that, until an admin confirms it.
 */
export function seedLedger(
  details: DetailEntry[],
  payments: SalaryPayment[],
  publishedBalance: number,
  formatMonth: (period: string) => string,
): Ledger {
  const drafts: EntryDraft[] = [
    ...details.map(fromDetail),
    ...payments
      .filter((payment) => payment.amount > 0)
      .map((payment): EntryDraft => ({
        date: payment.paid_on,
        memo: salaryMemo(formatMonth(payment.period)),
        kind: "salary",
        // These batches were sold before stock was tracked.
        lines: pair(COST_OF_SALES, CASH, round2(payment.amount)),
        party: payment.employee_name,
        period: payment.period,
        ref: `salary:${payment.id}`,
      })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const recorded = drafts.reduce(
    (sum, draft) =>
      draft.lines.reduce(
        (total, line) =>
          line.account === CASH ? total + line.debit - line.credit : total,
        sum,
      ),
    0,
  );
  const gap = round2(publishedBalance - recorded);
  if (gap !== 0 && drafts.length > 0) {
    drafts.unshift({
      date: drafts[0].date,
      memo: "أرصدة سابقة لم يُفصَّل مصدرها بعد (قيد التدقيق)",
      kind: "migrated",
      lines:
        gap > 0 ? pair(CASH, UNVERIFIED, gap) : pair(UNVERIFIED, CASH, -gap),
      ref: "opening",
    });
  }

  return drafts.reduce(
    (ledger, draft) => addEntry(ledger, { draft }).ledger,
    emptyLedger(),
  );
}
