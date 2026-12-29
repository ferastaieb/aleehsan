import "server-only";

import { fullChart } from "./accounting/chart";
import { buildTree, computeState, type TreeNode } from "./accounting/engine";
import {
  cashFlow,
  publicEntries,
  type CashFlow,
  type PublicEntry,
} from "./accounting/public";
import type { Account, LedgerState } from "./accounting/types";
import { cached } from "./cache";
import { loadPublicLedger, loadPublicStore } from "./db";

export type Books = {
  chart: Account[];
  state: LedgerState;
  tree: TreeNode[];
  /** Newest first. */
  entries: PublicEntry[];
  flow: CashFlow;
};

/** Everything visitors see about the money, worked out once a minute. */
export function getBooks(): Promise<Books> {
  return cached("books", async () => {
    const ledger = await loadPublicLedger();
    const chart = fullChart(ledger.accounts);
    const state = computeState(ledger);
    const entries = publicEntries(ledger);
    return {
      chart,
      state,
      tree: buildTree(chart, state),
      entries: [...entries].reverse(),
      flow: cashFlow(ledger, entries),
    };
  });
}

export function getSite() {
  return loadPublicStore();
}

/** Pieces sold before the accounting system plus the sales recorded in it. */
export function piecesSold(
  product: { id: number; sold: number },
  state: LedgerState,
) {
  return product.sold + (state.stock[product.id]?.sold ?? 0);
}
