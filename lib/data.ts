import "server-only";

import { loadDetails, loadPayroll, loadStore } from "./db";
import { formatMonth } from "./employees";
import type { DetailEntry } from "./types";

export async function getDashboardData() {
  const { settings, stories, gallery, products } = await loadStore();
  return { settings, stories, gallery, products };
}

/**
 * Expenses as shown to visitors: the ledger's expense lines plus one line per
 * month of salaries, so no individual wage is published.
 */
export async function getPublicExpenses(): Promise<DetailEntry[]> {
  const [details, { payments }] = await Promise.all([
    loadDetails(),
    loadPayroll(),
  ]);

  const months = new Map<string, { amount: number; lastPaidOn: string }>();
  for (const payment of payments) {
    const month = months.get(payment.period) ?? {
      amount: 0,
      lastPaidOn: payment.paid_on,
    };
    month.amount += payment.amount;
    if (payment.paid_on > month.lastPaidOn) {
      month.lastPaidOn = payment.paid_on;
    }
    months.set(payment.period, month);
  }

  const salaryLines: DetailEntry[] = [...months]
    .filter(([, month]) => month.amount > 0)
    .map(([period, month]) => ({
      id: -Number(period.replace("-", "")),
      kind: "expense",
      description: `رواتب الموظفين – ${formatMonth(period)}`,
      amount: month.amount,
      created_at: new Date(`${month.lastPaidOn}T12:00:00Z`).toISOString(),
    }));

  return [
    ...details.filter((entry) => entry.kind === "expense"),
    ...salaryLines,
  ].sort(
    (first, second) =>
      Date.parse(first.created_at) - Date.parse(second.created_at),
  );
}
