import { formatMonth } from "../employees";
import {
  ADMIN_SALARIES,
  CASH,
  CASH_USD,
  CHARITY,
  COST_OF_SALES,
  DONATIONS_CASH,
  DONATIONS_WITH_PURCHASE,
  EQUIPMENT,
  EXCHANGE,
  OPENING,
  PACKAGING,
  RAW,
  RECEIVABLES,
  SALES,
  SUPPLIERS,
  SURPLUS,
  UNVERIFIED,
  WAGES_DUE,
  WIP,
  fullChart,
} from "./chart";
import { originalKind, round2 } from "./engine";
import { KIND_LABELS } from "./operations";
import { salaryMemo } from "./seed";
import type { EntryLine, Ledger } from "./types";

/** What visitors may see of an entry: no names, no private notes. */
export type PublicEntry = {
  id: string;
  date: string;
  memo: string;
  label: string;
  lines: EntryLine[];
  /** "cancelled" was undone later, "correction" is what undid it. */
  status: "normal" | "cancelled" | "correction";
  /** Change in the pound box. Dollars count here only once exchanged. */
  cash: number;
  usd?: number;
  rate?: number;
  inKind: boolean;
};

const cashOf = (lines: EntryLine[]) =>
  round2(
    lines.reduce(
      (sum, line) => (line.account === CASH ? sum + line.debit - line.credit : sum),
      0,
    ),
  );

/**
 * The journal for visitors, oldest first. Salaries are shown as one entry per
 * month so nobody's wage is published.
 */
export function publicEntries(ledger: Ledger): PublicEntry[] {
  const byId = new Map(ledger.entries.map((entry) => [entry.id, entry]));
  const months = new Map<string, { date: string; net: Map<string, number> }>();
  const entries: PublicEntry[] = [];

  for (const entry of ledger.entries) {
    const kind = originalKind(entry, byId);
    if (kind === "salary" || kind === "wage_due") {
      const period = entry.period ?? entry.date.slice(0, 7);
      const month = months.get(period) ?? { date: entry.date, net: new Map() };
      // A deleted payment must not leave a trace in the month's date.
      if (entry.kind !== "reversal" && entry.reversed_by === undefined && entry.date > month.date) {
        month.date = entry.date;
      }
      for (const line of entry.lines) {
        month.net.set(
          line.account,
          (month.net.get(line.account) ?? 0) + line.debit - line.credit,
        );
      }
      months.set(period, month);
      continue;
    }
    entries.push({
      id: String(entry.id),
      date: entry.date,
      memo: entry.memo,
      label: KIND_LABELS[entry.kind],
      lines: entry.lines,
      status:
        entry.kind === "reversal"
          ? "correction"
          : entry.reversed_by === undefined
            ? "normal"
            : "cancelled",
      cash: cashOf(entry.lines),
      ...(entry.usd === undefined ? {} : { usd: entry.usd }),
      ...(entry.rate === undefined ? {} : { rate: entry.rate }),
      inKind: entry.kind === "donation_in_kind" || (entry.kind === "migrated" && entry.lines.length === 0),
    });
  }

  for (const [period, month] of months) {
    const lines = [...month.net]
      .map(([account, value]) => ({ account, value: round2(value) }))
      .filter(({ value }) => value !== 0)
      .sort((a, b) => b.value - a.value)
      .map(({ account, value }) => ({
        account,
        debit: Math.max(value, 0),
        credit: Math.max(-value, 0),
      }));
    if (lines.length === 0) continue;
    entries.push({
      id: `أجور ${period}`,
      date: month.date,
      memo: salaryMemo(formatMonth(period)),
      label: KIND_LABELS.salary,
      lines,
      status: "normal",
      cash: cashOf(lines),
      inKind: false,
    });
  }

  // Stable sort: entries of one day stay in the order they were recorded.
  return entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Everyday words for the other side of a cash movement. */
const IN_LABELS: Record<string, string> = {
  [CASH_USD]: "تصريف من صندوق الدولار",
  [EXCHANGE]: "تصريف من صندوق الدولار",
  [SALES]: "بيع المنتجات",
  [RECEIVABLES]: "بيع المنتجات",
  [DONATIONS_CASH]: "تبرعات",
  [DONATIONS_WITH_PURCHASE]: "تبرعات مع شراء",
  [OPENING]: "رصيد افتتاحي",
  [UNVERIFIED]: "أرصدة سابقة قيد التدقيق",
};
const OUT_LABELS: Record<string, string> = {
  [CASH_USD]: "شراء دولار",
  [EQUIPMENT]: "أفران ومعدات",
  [RAW]: "مواد الإنتاج والتغليف",
  [PACKAGING]: "مواد الإنتاج والتغليف",
  [SUPPLIERS]: "مواد الإنتاج والتغليف",
  [WIP]: "أجور العاملين",
  [WAGES_DUE]: "أجور العاملين",
  [COST_OF_SALES]: "أجور العاملين",
  [ADMIN_SALARIES]: "أجور العاملين",
  [CHARITY]: "العمل الخيري",
  [SURPLUS]: "أخرى",
};

export type FlowItem = { label: string; amount: number };

export type CashFlow = {
  in: FlowItem[];
  out: FlowItem[];
  totalIn: number;
  totalOut: number;
};

/** Where the cash came from and where it went, in everyday words. */
export function cashFlow(ledger: Ledger, entries: PublicEntry[]): CashFlow {
  const names = new Map(fullChart(ledger.accounts).map((item) => [item.code, item.name]));
  const totals = { in: new Map<string, number>(), out: new Map<string, number>() };

  for (const entry of entries) {
    if (entry.status !== "normal" || entry.cash === 0) continue;
    const incoming = entry.cash > 0;
    const labels = incoming ? IN_LABELS : OUT_LABELS;
    let others = entry.lines.filter(
      (line) => line.account !== CASH && (incoming ? line.credit : line.debit) > 0,
    );
    // A cash sale also moves stock to cost; only the sale brought the money.
    if (incoming && others.some((line) => line.account === SALES)) {
      others = others.filter((line) => line.account === SALES);
    }
    const weight = others.reduce((sum, line) => sum + line.debit + line.credit, 0);
    const side = incoming ? totals.in : totals.out;
    for (const line of others) {
      const label = labels[line.account] ?? names.get(line.account) ?? "أخرى";
      const share = (Math.abs(entry.cash) * (line.debit + line.credit)) / weight;
      side.set(label, (side.get(label) ?? 0) + share);
    }
  }

  const list = (side: Map<string, number>) =>
    [...side]
      .map(([label, amount]) => ({ label, amount: round2(amount) }))
      .sort((a, b) => b.amount - a.amount);
  const sum = (items: FlowItem[]) =>
    round2(items.reduce((total, item) => total + item.amount, 0));
  const incoming = list(totals.in);
  const outgoing = list(totals.out);
  return { in: incoming, out: outgoing, totalIn: sum(incoming), totalOut: sum(outgoing) };
}
