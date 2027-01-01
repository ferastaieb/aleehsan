import { RECEIVABLES } from "./chart";
import { round2 } from "./engine";
import type { Entry, Ledger } from "./types";

export type CustomerMove = {
  entry: Entry;
  /** Change in what the customer owes: a sale adds, a payment takes off. */
  amount: number;
};

export type CustomerAccount = {
  /** Empty for debts recorded without a name. */
  name: string;
  due: number;
  /** When the debt still open began. */
  since: string | null;
  moves: CustomerMove[];
};

/** Spellings that differ only in hamza, vowel marks or spacing are one person. */
const keyOf = (name: string) =>
  name
    .normalize("NFKC")
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** The spelling already in the books, so one person never gets two accounts. */
export function knownName(names: string[], typed: string): string {
  const name = typed.trim().replace(/\s+/g, " ");
  return names.find((item) => keyOf(item) === keyOf(name)) ?? name;
}

/** Everyone who bought something or owes money, largest debt first. */
export function customerAccounts(ledger: Ledger): CustomerAccount[] {
  const accounts = new Map<string, CustomerAccount>();
  for (const entry of ledger.entries) {
    const amount = round2(
      entry.lines.reduce(
        (sum, line) => (line.account === RECEIVABLES ? sum + line.debit - line.credit : sum),
        0,
      ),
    );
    // A cancelled cash sale must not keep a misspelt name in the list.
    const bought = entry.kind === "sell" && entry.reversed_by === undefined;
    if (amount === 0 && !bought) continue;
    const key = keyOf(entry.party ?? "");
    if (amount === 0 && !key) continue;
    const account = accounts.get(key) ?? {
      name: (entry.party ?? "").trim(),
      due: 0,
      since: null,
      moves: [],
    };
    if (amount !== 0) {
      if (account.due <= 0) account.since = entry.date;
      account.due = round2(account.due + amount);
      if (account.due <= 0) account.since = null;
      account.moves.push({ entry, amount });
    }
    accounts.set(key, account);
  }
  return [...accounts.values()].sort(
    (a, b) => b.due - a.due || a.name.localeCompare(b.name, "ar"),
  );
}
