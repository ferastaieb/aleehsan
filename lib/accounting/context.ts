import { WAGES_DUE } from "./chart";
import { customerAccounts } from "./customers";
import { computeState, openResults, round2 } from "./engine";
import type { OperationContext } from "./operations";
import type { Employee } from "../types";
import type { Ledger } from "./types";

/** The few figures the guided steps need, instead of the whole journal. */
export function operationContext(
  ledger: Ledger,
  products: OperationContext["products"],
  today: string,
  employees: Employee[] = [],
): OperationContext {
  const state = computeState(ledger);
  const currentYear = Number(today.slice(0, 4));
  const firstYear = ledger.entries.reduce(
    (year, entry) => Math.min(year, Number(entry.date.slice(0, 4))),
    currentYear,
  );
  const from = Math.max(firstYear, (state.closedThrough ?? 0) + 1);
  const years = [];
  for (let year = currentYear; year >= from; year -= 1) {
    years.push({ year, results: openResults(ledger, year) });
  }
  return {
    today,
    balances: state.balances,
    stock: state.stock,
    products: products.map(({ id, name, price, pack_size, pack_price }) => ({
      id,
      name,
      price,
      pack_size,
      pack_price,
    })),
    staff: employees
      .filter((employee) => employee.status === "active" && employee.wage_type === "batch")
      .map(({ id, name, wage }) => ({ id, name: name || "موظف بدون اسم", wage })),
    customers: customerAccounts(ledger)
      .filter((customer) => customer.name)
      .map(({ name, due }) => ({ name, due })),
    usd: state.usd,
    lastRate: ledger.entries.findLast((entry) => entry.rate !== undefined)?.rate ?? null,
    openBatches: state.batches
      .filter((batch) => batch.status === "open")
      .map(({ id, name, product_id, wip }) => ({ id, name, product_id, cost: wip })),
    nextBatch: ledger.batches.reduce((max, batch) => Math.max(max, batch.id), 0) + 1,
    depreciationRate: ledger.settings.depreciation_rate,
    batchesPerYear: ledger.settings.batches_per_year,
    years,
  };
}

/** Wages already charged to batches but not paid yet. */
export function wagesDue(ledger: Ledger): number {
  return round2(-(computeState(ledger).balances[WAGES_DUE] ?? 0));
}

/** What each employee is owed; negative when paid in advance. */
export function staffBalances(ledger: Ledger): Map<number, number> {
  const balances = new Map<number, number>();
  for (const entry of ledger.entries) {
    for (const { id, amount } of entry.staff ?? []) {
      balances.set(id, round2((balances.get(id) ?? 0) + amount));
    }
  }
  return balances;
}
