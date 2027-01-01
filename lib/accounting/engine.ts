import {
  EQUIPMENT,
  DEPRECIATION_TOTAL,
  FINISHED,
  PACKAGING,
  RAW,
  WIP,
  CASH,
  CASH_USD,
  fullChart,
  naturalSign,
} from "./chart";
import type {
  Account,
  Batch,
  BatchState,
  Entry,
  EntryDraft,
  EntryKind,
  Ledger,
  LedgerState,
} from "./types";

/** A message meant for the person at the keyboard. */
export class LedgerError extends Error {}

/** Money is kept to two decimals. */
export function round2(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

export function emptyLedger(): Ledger {
  return {
    version: 0,
    entries: [],
    accounts: [],
    batches: [],
    templates: [],
    settings: { depreciation_rate: 5, batches_per_year: 182 },
  };
}

export function entryTotal(entry: Pick<EntryDraft, "lines">): number {
  return round2(entry.lines.reduce((sum, line) => sum + line.debit, 0));
}

/** The kind of the original entry when `entry` is a reversal. */
export function originalKind(
  entry: Entry,
  byId: Map<number, Entry>,
): EntryKind {
  if (entry.kind !== "reversal" || entry.reverses === undefined) {
    return entry.kind;
  }
  return byId.get(entry.reverses)?.kind ?? entry.kind;
}

/** One pass over the journal; everything the site shows comes from here. */
export function computeState(ledger: Ledger): LedgerState {
  const byId = new Map(ledger.entries.map((entry) => [entry.id, entry]));
  const balances: Record<string, number> = {};
  const activity: Record<string, number> = {};
  const stock: LedgerState["stock"] = {};
  const batches = new Map<number, BatchState>(
    ledger.batches.map((batch) => [
      batch.id,
      {
        ...batch,
        status: "open",
        wip: 0,
        cost: 0,
        pieces: 0,
        parts: { raw: 0, packaging: 0, wages: 0, equipment: 0 },
      },
    ]),
  );
  let closedThrough: number | null = null;
  let usd = 0;

  for (const entry of ledger.entries) {
    const kind = originalKind(entry, byId);
    const isClosing = kind === "close_year";
    if (entry.kind === "close_year" && entry.reversed_by === undefined) {
      closedThrough = Math.max(closedThrough ?? 0, Number(entry.date.slice(0, 4)));
    }

    usd += entry.usd ?? 0;

    const batch =
      entry.batch === undefined ? undefined : batches.get(entry.batch);
    let finishedDelta = 0;

    for (const line of entry.lines) {
      const delta = line.debit - line.credit;
      balances[line.account] = (balances[line.account] ?? 0) + delta;
      if (!isClosing) {
        activity[line.account] = (activity[line.account] ?? 0) + delta;
      }
      if (line.account === FINISHED) finishedDelta += delta;
      if (batch) {
        if (line.account === WIP) {
          batch.wip += delta;
          if (kind !== "finish_batch") batch.cost += delta;
        } else if (kind !== "finish_batch") {
          if (line.account === RAW) batch.parts.raw -= delta;
          else if (line.account === PACKAGING) batch.parts.packaging -= delta;
          else if (line.account === DEPRECIATION_TOTAL) batch.parts.equipment -= delta;
          else batch.parts.wages -= delta;
        }
      }
    }

    if (batch && entry.kind === "finish_batch" && entry.reversed_by === undefined) {
      batch.status = "finished";
      batch.pieces = entry.qty ?? 0;
    }

    if (entry.product !== undefined) {
      const item = (stock[entry.product] ??= { qty: 0, cost: 0, sold: 0 });
      item.qty += entry.qty ?? 0;
      item.cost += finishedDelta;
      if (kind === "sell") item.sold -= entry.qty ?? 0;
    }
  }

  for (const table of [balances, activity]) {
    for (const code of Object.keys(table)) table[code] = round2(table[code]);
  }
  for (const item of Object.values(stock)) item.cost = round2(item.cost);
  for (const batch of batches.values()) {
    batch.wip = round2(batch.wip);
    batch.cost = round2(batch.cost);
    for (const part of Object.keys(batch.parts) as (keyof BatchState["parts"])[]) {
      batch.parts[part] = round2(batch.parts[part]);
    }
    if (batch.status === "open" && batch.cost === 0) batch.status = "cancelled";
  }

  return { balances, activity, stock, usd: round2(usd), batches: [...batches.values()], closedThrough };
}

/**
 * The books from the start to the end of `date`, in date order. A cancelled
 * entry is left out together with its correction: corrections carry the day
 * they were made, so an earlier date would otherwise show the mistake.
 */
export function ledgerAt(ledger: Ledger, date: string): Ledger {
  return {
    ...ledger,
    entries: ledger.entries
      .filter(
        (entry) =>
          entry.date <= date && entry.kind !== "reversal" && entry.reversed_by === undefined,
      )
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
  };
}

/** Balance in the account's own direction: positive means "has some". */
export function balanceOf(
  state: Pick<LedgerState, "balances">,
  code: string,
  type: Account["type"],
): number {
  return round2((state.balances[code] ?? 0) * naturalSign(type));
}

function checkDraft(chart: Map<string, Account>, draft: EntryDraft) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || Number.isNaN(Date.parse(draft.date))) {
    throw new LedgerError("التاريخ غير صحيح.");
  }
  if (!draft.memo.trim()) {
    throw new LedgerError("اكتب بياناً يوضح العملية.");
  }
  const dollarCost = round2(
    draft.lines.reduce(
      (sum, line) => (line.account === CASH_USD ? sum + line.debit - line.credit : sum),
      0,
    ),
  );
  const usd = draft.usd ?? 0;
  if (!Number.isFinite(usd) || (dollarCost !== 0 && Math.sign(usd) !== Math.sign(dollarCost))) {
    throw new LedgerError("اكتب عدد الدولارات التي دخلت صندوق الدولار أو خرجت منه.");
  }
  if (usd !== 0 && dollarCost === 0) {
    throw new LedgerError("عدد الدولارات يحتاج سطراً على حساب «صندوق الدولار».");
  }
  if (draft.lines.length === 0) return;
  if (draft.lines.length < 2) {
    throw new LedgerError("القيد يحتاج طرفين على الأقل: مدين ودائن.");
  }
  let debit = 0;
  let credit = 0;
  for (const line of draft.lines) {
    const target = chart.get(line.account);
    if (!target || target.group) {
      throw new LedgerError(`الحساب ${line.account} غير موجود أو لا يُسجَّل عليه مباشرة.`);
    }
    if (
      !Number.isFinite(line.debit) ||
      !Number.isFinite(line.credit) ||
      line.debit < 0 ||
      line.credit < 0 ||
      line.debit > 0 === line.credit > 0
    ) {
      throw new LedgerError(`أدخل مبلغاً واحداً في سطر «${target.name}»: إما مدين أو دائن.`);
    }
    debit += line.debit;
    credit += line.credit;
  }
  if (round2(debit) !== round2(credit)) {
    throw new LedgerError(
      `القيد غير متوازن: المدين ${round2(debit)} والدائن ${round2(credit)}.`,
    );
  }
}

const NEVER_NEGATIVE: [string, string][] = [
  [RAW, "المواد الأولية في المخزون لا تكفي. سجّل شراء المواد أولاً."],
  [PACKAGING, "مواد التغليف في المخزون لا تكفي. سجّل شراءها أولاً."],
  [WIP, "المبلغ أكبر من تكلفة الإنتاج تحت التشغيل."],
  [FINISHED, "المنتجات الجاهزة في المخزون لا تكفي."],
];

/** No dollars left, yet the account still shows a value it did not before. */
const worsened = (before: LedgerState, after: LedgerState) =>
  Math.abs(after.balances[CASH_USD] ?? 0) > 0.005 && before.usd !== 0;

function checkState(before: LedgerState, after: LedgerState, kind: EntryKind) {
  // Only refuse what this entry makes worse, so an old problem never locks
  // the books against the entry that would fix it.
  const worse = (code: string) =>
    (after.balances[code] ?? 0) < -0.005 &&
    (after.balances[code] ?? 0) < (before.balances[code] ?? 0);

  for (const [code, message] of NEVER_NEGATIVE) {
    if (worse(code)) throw new LedgerError(message);
  }
  // Accountants may record cash out of order; the guided steps may not.
  if (kind !== "manual" && kind !== "reversal" && worse(CASH)) {
    throw new LedgerError(
      "الصندوق لا يكفي لهذا المبلغ. إن كان في الصندوق نقود أكثر من المسجّل، ابدأ بخطوة «مطابقة صندوق الليرة».",
    );
  }
  if (after.usd < 0 && after.usd < before.usd) {
    throw new LedgerError("الدولارات في الصندوق لا تكفي.");
  }
  if (worse(CASH_USD) || (after.usd === 0 && worsened(before, after) && kind !== "reversal")) {
    throw new LedgerError(
      "قيمة صندوق الدولار بالليرة لا توافق عدد الدولارات. استعمل خطوة «تصريف» ليحسبها النظام.",
    );
  }
  const wear = -(after.balances[DEPRECIATION_TOTAL] ?? 0);
  if (
    wear > (after.balances[EQUIPMENT] ?? 0) + 0.005 &&
    wear > -(before.balances[DEPRECIATION_TOTAL] ?? 0)
  ) {
    throw new LedgerError("الإهلاك لا يمكن أن يتجاوز ثمن المعدات.");
  }
  for (const [id, item] of Object.entries(after.stock)) {
    const old = before.stock[id]?.qty ?? 0;
    if (item.qty < 0 && item.qty < old) {
      throw new LedgerError("عدد القطع في المخزون لا يكفي لهذه العملية.");
    }
    if (item.cost < -0.005 && item.cost < (before.stock[id]?.cost ?? 0)) {
      throw new LedgerError("قيمة المنتج في المخزون لا تكفي لهذه العملية.");
    }
  }
  const oldBatches = new Map(before.batches.map((batch) => [batch.id, batch]));
  for (const batch of after.batches) {
    const old = oldBatches.get(batch.id);
    const unsettled =
      batch.wip < -0.005 || (batch.status === "finished" && Math.abs(batch.wip) > 0.005);
    if (unsettled && (!old || old.wip !== batch.wip || old.status !== batch.status)) {
      throw new LedgerError(
        `«${batch.name}» عيار منتهٍ. اعكس قيد إنهائه أولاً ثم عدّل تكلفته.`,
      );
    }
  }
}

export type NewEntry = {
  draft: EntryDraft;
  /** Creates this batch and links the entry to it. */
  batch?: Omit<Batch, "id">;
};

/** Returns a new ledger with the entry added, or throws a LedgerError. */
export function addEntry(
  ledger: Ledger,
  { draft, batch }: NewEntry,
  extra: Pick<Entry, "reverses"> = {},
): { ledger: Ledger; entry: Entry } {
  const duplicate = draft.key
    ? ledger.entries.find((entry) => entry.key === draft.key)
    : undefined;
  if (duplicate) return { ledger, entry: duplicate };

  checkDraft(new Map(fullChart(ledger.accounts).map((item) => [item.code, item])), draft);

  const before = computeState(ledger);
  const isClosing =
    draft.kind === "close_year" ||
    (extra.reverses !== undefined &&
      ledger.entries.find((entry) => entry.id === extra.reverses)?.kind === "close_year");
  if (
    before.closedThrough !== null &&
    !isClosing &&
    Number(draft.date.slice(0, 4)) <= before.closedThrough
  ) {
    throw new LedgerError(`سنة ${draft.date.slice(0, 4)} مقفلة. اختر تاريخاً بعدها.`);
  }

  const id = ledger.entries.reduce((max, entry) => Math.max(max, entry.id), 0) + 1;
  const batches = [...ledger.batches];
  let batchId = draft.batch;
  if (batch) {
    batchId = batches.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    batches.push({ id: batchId, ...batch });
  }

  const entry: Entry = {
    ...draft,
    memo: draft.memo.trim(),
    lines: draft.lines.map((line) => ({
      account: line.account,
      debit: round2(line.debit),
      credit: round2(line.credit),
    })),
    ...(batchId === undefined ? {} : { batch: batchId }),
    ...extra,
    ...(draft.usd === undefined ? {} : { usd: round2(draft.usd) }),
    id,
    created_at: new Date().toISOString(),
  };
  // Retry keys only matter for the latest saves; random text is what would
  // fill the stored item fastest.
  const keysFrom = ledger.entries.length - 50;
  const entries = ledger.entries.map((item, index) => {
    if (item.id === extra.reverses) return { ...item, reversed_by: id };
    if (index < keysFrom && item.key) {
      const { key: _key, ...rest } = item;
      return rest;
    }
    return item;
  });
  entries.push(entry);

  const next = { ...ledger, entries, batches };
  checkState(before, computeState(next), draft.kind);
  return { ledger: next, entry };
}

/** Accounting never deletes: a mistake is cancelled by its mirror image. */
export function reverseEntry(
  ledger: Ledger,
  entryId: number,
  today: string,
): { ledger: Ledger; entry: Entry } {
  const target = ledger.entries.find((entry) => entry.id === entryId);
  if (!target) throw new LedgerError("القيد غير موجود.");
  if (target.kind === "reversal") throw new LedgerError("هذا قيد تصحيح ولا يُعكس. سجّل العملية من جديد.");
  if (target.reversed_by !== undefined) throw new LedgerError("هذا القيد معكوس من قبل.");
  return addEntry(
    ledger,
    {
      draft: {
        // A closing entry is undone inside the year it closed.
        date: target.kind === "close_year" ? target.date : today,
        memo: `تصحيح القيد ${target.id}: ${target.memo}`,
        kind: "reversal",
        lines: target.lines.map((line) => ({
          account: line.account,
          debit: line.credit,
          credit: line.debit,
        })),
        ...(target.batch === undefined ? {} : { batch: target.batch }),
        ...(target.product === undefined ? {} : { product: target.product }),
        ...(target.qty === undefined ? {} : { qty: -target.qty }),
        ...(target.usd === undefined ? {} : { usd: -target.usd }),
        ...(target.rate === undefined ? {} : { rate: target.rate }),
        ...(target.staff
          ? { staff: target.staff.map(({ id, amount }) => ({ id, amount: -amount })) }
          : {}),
        ...(target.party ? { party: target.party } : {}),
        ...(target.period ? { period: target.period } : {}),
      },
    },
    { reverses: target.id },
  );
}

/** Revenue and expense balances not yet closed, up to the end of `year`. */
export function openResults(ledger: Ledger, year: number): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const entry of ledger.entries) {
    if (Number(entry.date.slice(0, 4)) > year) continue;
    for (const line of entry.lines) {
      if (line.account[0] !== "4" && line.account[0] !== "5") continue;
      totals[line.account] = round2(
        (totals[line.account] ?? 0) + line.debit - line.credit,
      );
    }
  }
  return Object.fromEntries(Object.entries(totals).filter(([, value]) => value !== 0));
}

export type TreeNode = {
  account: Account;
  /** In the account's own direction. */
  balance: number;
  children: TreeNode[];
};

/** The whole chart with every group totalled from its children. */
export function buildTree(chart: Account[], state: LedgerState): TreeNode[] {
  const childrenOf = new Map<string | null, Account[]>();
  for (const item of chart) {
    const siblings = childrenOf.get(item.parent);
    if (siblings) siblings.push(item);
    else childrenOf.set(item.parent, [item]);
  }
  const build = (item: Account): TreeNode => {
    const children = (childrenOf.get(item.code) ?? []).map(build);
    const own = balanceOf(state, item.code, item.type);
    return {
      account: item,
      balance: round2(children.reduce((sum, child) => sum + child.balance, own)),
      children,
    };
  };
  return (childrenOf.get(null) ?? []).map(build);
}

/** Revenue minus expense since the last year-end closing. */
export function openSurplus(state: LedgerState): number {
  let total = 0;
  for (const [code, value] of Object.entries(state.balances)) {
    if (code[0] === "4" || code[0] === "5") total -= value;
  }
  return round2(total);
}
