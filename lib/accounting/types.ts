export type AccountType =
  | "asset"
  | "liability"
  | "equity"
  | "revenue"
  | "expense";

export type Account = {
  code: string;
  name: string;
  type: AccountType;
  parent: string | null;
  /** One plain sentence for people who are not accountants. */
  help: string;
  /** Groups only add up their children; nothing is posted to them. */
  group?: boolean;
  custom?: boolean;
};

export type EntryLine = { account: string; debit: number; credit: number };

export type EntryKind =
  | "buy_materials"
  | "buy_equipment"
  | "pay_supplier"
  | "start_batch"
  | "add_batch_cost"
  | "finish_batch"
  | "spoil_stock"
  | "sell"
  | "collect"
  | "old_debt"
  | "donation_cash"
  | "donation_in_kind"
  | "charity"
  | "give_products"
  | "pay_expense"
  | "salary"
  | "wage_due"
  | "count_cash"
  | "buy_usd"
  | "sell_usd"
  | "count_usd"
  | "opening_stock"
  | "approve_opening"
  | "depreciation"
  | "close_year"
  | "manual"
  | "migrated"
  | "reversal";

export type EntryDraft = {
  /** "YYYY-MM-DD" */
  date: string;
  /** Public: visitors read this. */
  memo: string;
  kind: EntryKind;
  /** Empty for contributions recorded without a value. */
  lines: EntryLine[];
  batch?: number;
  product?: number;
  /** Change in finished pieces of `product`: positive in, negative out. */
  qty?: number;
  /** Change in dollars held: positive in, negative out. */
  usd?: number;
  /** New Syrian pounds per dollar, when dollars moved. */
  rate?: number;
  /** Private: customer, supplier or donor name. */
  party?: string;
  /** Private. */
  note?: string;
  /** Private: change in what each employee is owed. Positive means owed more. */
  staff?: { id: number; amount: number }[];
  /** Month a salary is for, "YYYY-MM". */
  period?: string;
  /** Record this entry came from, e.g. "salary:3" or "detail:2". */
  ref?: string;
  /** Set by the browser so a retried submit is saved once. */
  key?: string;
};

export type Entry = EntryDraft & {
  id: number;
  created_at: string;
  /** Id of the entry this one cancels. */
  reverses?: number;
  /** Id of the entry that cancelled this one. */
  reversed_by?: number;
};

export type Batch = {
  id: number;
  name: string;
  product_id: number;
  product_name: string;
  started_on: string;
};

export type JournalTemplate = {
  id: string;
  name: string;
  memo: string;
  lines: { account: string; side: "debit" | "credit" }[];
};

export type LedgerSettings = {
  /** Yearly wear of the equipment, in percent of its cost. */
  depreciation_rate: number;
  /** Used to spread the yearly wear over batches; 0 = not set. */
  batches_per_year: number;
};

export type Ledger = {
  version: number;
  entries: Entry[];
  accounts: Account[];
  batches: Batch[];
  templates: JournalTemplate[];
  settings: LedgerSettings;
};

export type BatchState = Batch & {
  status: "open" | "finished" | "cancelled";
  /** Cost still sitting in work in progress. */
  wip: number;
  /** Everything charged to the batch. */
  cost: number;
  pieces: number;
  parts: { raw: number; packaging: number; wages: number; equipment: number };
};

export type StockState = { qty: number; cost: number; sold: number };

export type LedgerState = {
  /** Debit minus credit, per account. */
  balances: Record<string, number>;
  /** Same, without year-end closing entries: lifetime revenue and expense. */
  activity: Record<string, number>;
  stock: Record<string, StockState>;
  /** Dollars held. Their cost in pounds is the balance of CASH_USD. */
  usd: number;
  batches: BatchState[];
  closedThrough: number | null;
};
