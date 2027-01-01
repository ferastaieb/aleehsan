import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import { gzipSync } from "node:zlib";

import { ledgerWorkbook } from "../lib/accounting/export";
import {
  addEntry,
  buildTree,
  computeState,
  emptyLedger,
  ledgerAt,
  openResults,
  openSurplus,
  reverseEntry,
} from "../lib/accounting/engine";
import { fullChart } from "../lib/accounting/chart";
import {
  OPERATIONS,
  buildOperation,
  type OperationId,
  type Values,
} from "../lib/accounting/operations";
import { operationContext, staffBalances } from "../lib/accounting/context";
import { customerAccounts } from "../lib/accounting/customers";
import { cashFlow, publicEntries } from "../lib/accounting/public";
import { seedLedger } from "../lib/accounting/seed";
import type { Ledger } from "../lib/accounting/types";
import type { Employee } from "../lib/types";
import { whatsappHref } from "../lib/contact";
import { formatMonth } from "../lib/employees";
import { parseNumber } from "../lib/format";
import { equipmentName, priceIn, readEquipment, readRecipe, unlistedEquipment } from "../lib/workshop";

const TODAY = "2026-12-29";
const PRODUCTS = [
  { id: 1, name: "قرص المحبة", price: 90, pack_size: 7, pack_price: 600 },
  { id: 3, name: "بسكويت", price: 75, pack_size: 0, pack_price: 0 },
];

function run(ledger: Ledger, id: OperationId, values: Values): Ledger {
  const context = operationContext(ledger, PRODUCTS, TODAY);
  return addEntry(ledger, buildOperation(context, id, { date: TODAY, ...values })).ledger;
}

function checkBalanced(ledger: Ledger) {
  const state = computeState(ledger);
  const total = Object.values(state.balances).reduce((sum, value) => sum + value, 0);
  assert.ok(Math.abs(total) < 0.005, `trial balance is off by ${total}`);
  const tree = buildTree(fullChart(ledger.accounts), state);
  const [assets, liabilities, equity] = tree.map((node) => node.balance);
  assert.ok(
    Math.abs(assets - liabilities - equity - openSurplus(state)) < 0.005,
    "assets = liabilities + net assets",
  );
  return state;
}

const balance = (ledger: Ledger, code: string) => checkBalanced(ledger).balances[code] ?? 0;

/** The example drawn on the accountant's sheet. */
function sheetExample(): Ledger {
  let ledger = emptyLedger();
  ledger = run(ledger, "donation_cash", { amount: "20000" });
  ledger = run(ledger, "buy_equipment", { amount: "10000", detail: "فرن", pay: "cash" });
  ledger = run(ledger, "buy_materials", { what: "raw", amount: "600", pay: "cash" });
  ledger = run(ledger, "start_batch", {
    product: "1",
    name: "عيار ١",
    raw: "600",
    wages: "200",
    wages_from: "cash",
    wear: "50",
  });
  ledger = run(ledger, "finish_batch", { batch: "1", qty: "100" });
  return ledger;
}

test("the accountant's example: 600 + 200 + 50 becomes 850 of finished goods, sold for 1200", () => {
  let ledger = sheetExample();
  assert.equal(balance(ledger, "1310"), 0);
  assert.equal(balance(ledger, "1330"), 0);
  assert.equal(balance(ledger, "1340"), 850);
  assert.equal(balance(ledger, "1590"), -50);

  ledger = run(ledger, "sell", { product: "1", qty: "100", price: "12", pay: "credit", party: "نقطة سرية" });
  assert.equal(balance(ledger, "1200"), 1200);
  assert.equal(balance(ledger, "4100"), -1200);
  assert.equal(balance(ledger, "5400"), 850);
  assert.equal(balance(ledger, "1340"), 0);
  assert.equal(computeState(ledger).stock["1"].sold, 100);

  ledger = run(ledger, "collect", { amount: "1200", party: "نقطة سرية" });
  assert.equal(balance(ledger, "1200"), 0);
  assert.equal(balance(ledger, "1100"), 20000 - 10000 - 600 - 200 + 1200);
});

test("every guided operation builds a balanced entry", () => {
  let ledger = sheetExample();
  const done = new Set<string>();
  const step = (id: OperationId, values: Values) => {
    ledger = run(ledger, id, values);
    checkBalanced(ledger);
    done.add(id);
  };
  for (const id of ["donation_cash", "buy_equipment", "buy_materials", "start_batch", "finish_batch"]) done.add(id);
  step("buy_materials", { what: "packaging", amount: "٣٠٠", pay: "credit", party: "مورد" });
  step("pay_supplier", { amount: "100", party: "مورد" });
  step("start_batch", { product: "3", packaging: "50", wages: "70", wages_from: "due" });
  step("add_batch_cost", { batch: "2", packaging: "30" });
  assert.equal(balance(ledger, "2200"), -70);
  assert.equal(computeState(ledger).batches[1].cost, 150);
  step("sell", { product: "1", qty: "3", price: "90", pay: "credit", party: "س" });
  step("collect", { amount: "270", party: "س" });
  step("old_debt", { amount: "50", party: "س" });
  step("spoil_stock", { what: "product", product: "1", qty: "7" });
  step("spoil_stock", { what: "packaging", amount: "20" });
  step("give_products", { product: "1", qty: "10" });
  step("donation_in_kind", { what: "raw", detail: "سمن", amount: "400" });
  step("donation_in_kind", { what: "service", detail: "توصيل" });
  step("charity", { amount: "150", detail: "مساعدة" });
  step("pay_expense", { what: "printing", amount: "40" });
  step("opening_stock", { what: "product", product: "3", qty: "20", amount: "900" });
  step("count_cash", { actual: "9000", reason: "sales" });
  assert.equal(balance(ledger, "1100"), 9000);
  step("count_cash", { actual: "0", reason: "expense" });
  assert.equal(balance(ledger, "1100"), 0);
  step("count_cash", { actual: "50000", reason: "before" });
  step("count_usd", { usd: "657", rate: "120", reason: "before" });
  step("buy_usd", { usd: "100", rate: "125" });
  step("sell_usd", { usd: "300", rate: "130" });
  step("count_cash", { actual: "0", reason: "before" });
  step("depreciation", { amount: "500" });
  step("approve_opening", {});
  assert.equal(balance(ledger, "3900"), 0);
  step("close_year", { year: "2026" });
  assert.deepEqual(OPERATIONS.map((item) => item.id).filter((id) => !done.has(id)), []);

  const state = checkBalanced(ledger);
  assert.equal(openSurplus(state), 0);
  assert.deepEqual(openResults(ledger, 2026), {});
  assert.ok(state.activity["4100"] < 0, "lifetime sales survive the closing");
  assert.throws(() => run(ledger, "donation_cash", { amount: "5" }), /مقفلة/);

  // Undoing the closing opens the year again.
  const closing = ledger.entries.at(-1)!;
  ledger = reverseEntry(ledger, closing.id, "2027-01-05").ledger;
  checkBalanced(ledger);
  run(ledger, "donation_cash", { amount: "5" });
});

test("mistakes are refused with a clear reason", () => {
  const ledger = sheetExample();
  const refuse = (id: OperationId, values: Values, reason: RegExp) =>
    assert.throws(() => run(ledger, id, values), reason);
  refuse("sell", { product: "1", qty: "101", price: "12", pay: "cash" }, /الموجود/);
  refuse("sell", { product: "3", qty: "1", price: "12", pay: "cash" }, /لا توجد قطع/);
  refuse("sell", { product: "1", qty: "1.5", price: "12", pay: "cash" }, /صحيحاً/);
  refuse("sell", { product: "1", qty: "1", price: "12", pay: "credit" }, /اسم الزبون/);
  refuse("start_batch", { product: "1", raw: "1" }, /المواد الأولية/);
  refuse("start_batch", { product: "1" }, /تكلفة واحدة/);
  refuse("charity", { amount: "999999", detail: "x" }, /الصندوق لا يكفي/);
  refuse("depreciation", { amount: "9951" }, /الإهلاك/);
  refuse("donation_cash", { amount: "abc" }, /رقم/);
  refuse("donation_cash", { amount: "-5" }, /رقم/);
  const manual = (lines: { account: string; debit: number; credit: number }[]) => () =>
    addEntry(ledger, { draft: { date: TODAY, memo: "x", kind: "manual", lines } });
  assert.throws(manual([{ account: "1100", debit: 5, credit: 0 }, { account: "4100", debit: 0, credit: 4 }]), /غير متوازن/);
  assert.throws(manual([{ account: "1", debit: 5, credit: 0 }, { account: "4100", debit: 0, credit: 5 }]), /لا يُسجَّل/);
  assert.throws(manual([{ account: "1100", debit: 5, credit: 5 }, { account: "4100", debit: 5, credit: 5 }]), /إما مدين/);
});

test("reversing restores every balance and respects what came after", () => {
  const start = sheetExample();
  const before = computeState(start);
  const sold = run(start, "sell", { product: "1", qty: "40", price: "12", pay: "cash" });
  assert.throws(() => reverseEntry(sold, 5, TODAY), /لا يكفي|لا تكفي/, "cannot undo a batch already sold");
  const undone = reverseEntry(sold, 6, TODAY).ledger;
  const after = checkBalanced(undone);
  for (const code of new Set([...Object.keys(before.balances), ...Object.keys(after.balances)])) {
    assert.equal(after.balances[code] ?? 0, before.balances[code] ?? 0, code);
  }
  assert.deepEqual(after.stock["1"], { qty: 100, cost: 850, sold: 0 });
  assert.throws(() => reverseEntry(undone, 6, TODAY), /معكوس/);
  assert.throws(() => reverseEntry(undone, 7, TODAY), /تصحيح/);
  // A finished batch's costs are locked until the batch is reopened.
  assert.throws(() => reverseEntry(start, 4, TODAY), /منتهٍ|تكلفة/);
  const reopened = reverseEntry(start, 5, TODAY).ledger;
  assert.equal(computeState(reopened).batches[0].status, "open");
  const cancelled = reverseEntry(reopened, 4, TODAY).ledger;
  assert.equal(computeState(cancelled).batches[0].status, "cancelled");
  assert.equal(balance(cancelled, "1310"), 600);
});

test("a retried save is recorded once", () => {
  const built = { draft: { date: TODAY, memo: "x", kind: "manual" as const, key: "abc", lines: [
    { account: "1100", debit: 5, credit: 0 },
    { account: "4210", debit: 0, credit: 5 },
  ] } };
  const once = addEntry(emptyLedger(), built).ledger;
  assert.equal(addEntry(once, built).ledger, once);
});

const LIVE_LIKE = seedLedger(
  [
    { id: 1, kind: "income", description: "تبرع فاعل خير ١", amount: 10000, created_at: "2026-01-11T00:11:13.690Z" },
    { id: 2, kind: "expense", description: "فرن وقاعدة", amount: 92000, created_at: "2026-01-11T00:11:13.690Z" },
    { id: 3, kind: "in-kind", description: "تبرع بأدوات المطبخ", amount: null, created_at: "2026-01-11T00:11:13.690Z" },
    { id: 4, kind: "income", description: "تبرع فاعل خير ٢", amount: 5000, created_at: "2026-05-26T20:20:12.247Z" },
    { id: 5, kind: "expense", description: "أدوات مطبخ", amount: 10000, created_at: "2026-06-27T20:57:45.905Z" },
    { id: 6, kind: "expense", description: "فرن وجرة غاز", amount: 63000, created_at: "2026-12-01T12:59:03.226Z" },
  ],
  [
    { id: 1, employee_id: 1, employee_name: "موظف سري أول", amount: 14500, period: "2026-10", paid_on: "2026-10-28", note: "", created_at: "" },
    { id: 2, employee_id: 1, employee_name: "موظف سري أول", amount: 10500, period: "2026-11", paid_on: "2026-11-29", note: "", created_at: "" },
    { id: 3, employee_id: 3, employee_name: "موظف سري ثان", amount: 10500, period: "2026-11", paid_on: "2026-11-29", note: "", created_at: "" },
    { id: 4, employee_id: 2, employee_name: "موظف سري ثالث", amount: 10000, period: "2026-11", paid_on: "2026-11-29", note: "", created_at: "" },
  ],
  165190,
  formatMonth,
);

test("old payments move into the books without changing the published figures", () => {
  assert.equal(LIVE_LIKE.entries.length, 11);
  assert.equal(balance(LIVE_LIKE, "1100"), 165190);
  assert.equal(balance(LIVE_LIKE, "1510"), 165000);
  assert.equal(balance(LIVE_LIKE, "4210"), -15000);
  assert.equal(balance(LIVE_LIKE, "5400"), 45500);
  assert.equal(balance(LIVE_LIKE, "3900"), -360690);
  const flow = cashFlow(LIVE_LIKE, publicEntries(LIVE_LIKE));
  assert.equal(flow.totalOut, 210500);
  assert.equal(flow.totalIn - flow.totalOut, 165190);
});

test("visitors never see names, private notes or single wages", () => {
  let ledger = run(LIVE_LIKE, "opening_stock", { what: "product", product: "1", qty: "9", amount: "90", note: "ملاحظة سرية" });
  ledger = run(ledger, "sell", { product: "1", qty: "9", price: "90", pay: "credit", party: "زبون سري", note: "ملاحظة سرية" });
  ledger = run(ledger, "donation_cash", { amount: "77", party: "متبرع سري" });
  const seen = JSON.stringify(publicEntries(ledger));
  assert.ok(!seen.includes("سري"), "private text reached the public journal");
  assert.ok(!seen.includes("10500"), "a single wage reached the public journal");
  const november = publicEntries(ledger).find((entry) => entry.id === "أجور 2026-11");
  assert.equal(november?.cash, -31000);

  // A cancelled salary disappears instead of hinting at one person's pay.
  const removed = reverseEntry(ledger, ledger.entries.find((e) => e.ref === "salary:1")!.id, TODAY).ledger;
  assert.ok(!publicEntries(removed).some((entry) => entry.id === "أجور 2026-10"));
});

test("a cash sale counts once in the money summary", () => {
  let ledger = sheetExample();
  ledger = run(ledger, "sell", { product: "1", qty: "10", price: "12", pay: "cash" });
  const sales = cashFlow(ledger, publicEntries(ledger)).in.find((item) => item.label === "بيع المنتجات");
  assert.equal(sales?.amount, 120);
});

test("dollars: bought, given, exchanged back and counted", () => {
  let ledger = run(emptyLedger(), "donation_cash", { amount: "20000" });
  ledger = run(ledger, "buy_usd", { usd: "100", rate: "120" });
  assert.equal(balance(ledger, "1100"), 8000);
  assert.equal(balance(ledger, "1110"), 12000);
  ledger = run(ledger, "donation_cash", { currency: "usd", usd: "100", rate: "130" });
  assert.equal(computeState(ledger).usd, 200);
  // Average cost is 125, so selling 80 at 131 earns 6 each.
  ledger = run(ledger, "sell_usd", { usd: "80", rate: "131" });
  assert.equal(balance(ledger, "4300"), -480);
  assert.equal(balance(ledger, "1110"), 15000);
  assert.equal(computeState(ledger).usd, 120);

  const entries = publicEntries(ledger);
  assert.equal(entries[2].cash, 0, "donated dollars reach the pound box only when exchanged");
  const flow = cashFlow(ledger, entries);
  assert.equal(
    flow.totalIn - flow.totalOut,
    balance(ledger, "1100"),
    "the summary adds up to the pound box",
  );

  assert.equal(flow.in.find((item) => item.label === "تصريف من صندوق الدولار")?.amount, 80 * 131);

  const loss = run(ledger, "sell_usd", { usd: "120", rate: "100" });
  assert.equal(balance(loss, "1110"), 0);
  assert.equal(balance(loss, "4300"), -480 + 3000);
  const lossFlow = cashFlow(loss, publicEntries(loss));
  assert.equal(lossFlow.totalIn - lossFlow.totalOut, balance(loss, "1100"));
  const undone = reverseEntry(loss, loss.entries.at(-1)!.id, TODAY).ledger;
  assert.equal(computeState(undone).usd, 120);
  assert.equal(balance(undone, "1110"), 15000);

  assert.throws(() => run(ledger, "sell_usd", { usd: "121", rate: "130" }), /فقط/);
  assert.throws(() => run(ledger, "buy_usd", { usd: "1", rate: "12000" }), /القديمة/);
  assert.throws(() => run(ledger, "buy_usd", { usd: "9999", rate: "120" }), /الصندوق لا يكفي/);
  assert.throws(() => reverseEntry(loss, 2, TODAY), /لا تكفي/, "dollars already spent");
  const manual = (usd?: number) =>
    addEntry(ledger, { draft: { date: TODAY, memo: "x", kind: "manual", usd, lines: [
      { account: "1110", debit: 130, credit: 0 },
      { account: "1100", debit: 0, credit: 130 },
    ] } });
  assert.throws(() => manual(), /عدد الدولارات/);
  assert.throws(() => manual(-1), /عدد الدولارات/);
  assert.equal(computeState(manual(1).ledger).usd, 121);
});

test("selling by the bag takes its pieces from stock", () => {
  const ledger = run(sheetExample(), "sell", { product: "1", unit: "pack", qty: "3", price: "600", pay: "cash" });
  assert.equal(balance(ledger, "4100"), -1800);
  assert.equal(computeState(ledger).stock["1"].qty, 79);
  assert.match(ledger.entries.at(-1)!.memo, /٣ أكياس/);
});

test("each batch adds a wage to its workers' accounts until they are paid", () => {
  const worker = (id: number, status: Employee["status"] = "active"): Employee => ({
    id, status, name: `عامل سري ${id}`, role: "", work_area: "production", phone: "", wage: 1000,
    wage_type: "batch", work_days: [], start_time: "09:00", end_time: "17:00", hire_date: "",
    notes: "", created_at: "",
  });
  const staff = [worker(1), worker(2), worker(3, "paused")];
  const go = (ledger: Ledger, id: OperationId, values: Values) =>
    addEntry(ledger, buildOperation(
      operationContext(ledger, PRODUCTS, TODAY, staff), id, { date: TODAY, ...values },
    )).ledger;

  let ledger = go(emptyLedger(), "donation_cash", { amount: "9000" });
  ledger = go(ledger, "buy_materials", { what: "raw", amount: "600", pay: "cash" });
  ledger = go(ledger, "start_batch", { product: "1", raw: "600", staff: "1,2", wages: "50", wages_from: "cash" });
  assert.equal(balance(ledger, "2200"), -2000);
  assert.equal(balance(ledger, "1100"), 8350);
  assert.equal(computeState(ledger).batches[0].cost, 2650);
  assert.equal(computeState(ledger).batches[0].parts.wages, 2050);
  ledger = go(ledger, "add_batch_cost", { batch: "1", staff: "2" });
  assert.deepEqual([...staffBalances(ledger)], [[1, 1000], [2, 2000]]);
  assert.throws(() => go(ledger, "start_batch", { product: "1", staff: "3" }), /الموظفين/);
  assert.ok(!JSON.stringify(publicEntries(ledger)).includes("سري"));

  const undone = reverseEntry(ledger, ledger.entries.at(-1)!.id, TODAY).ledger;
  assert.deepEqual([...staffBalances(undone)], [[1, 1000], [2, 1000]]);

  // Wages owed for a month and paid later stay one public line, without staff.
  const period = "2026-11";
  const owed = addEntry(ledger, { draft: { date: TODAY, memo: "مكافأة", kind: "wage_due", period, party: "سري", staff: [{ id: 1, amount: 300 }], lines: [
    { account: "5400", debit: 300, credit: 0 }, { account: "2200", debit: 0, credit: 300 },
  ] } }).ledger;
  const month = publicEntries(owed).find((entry) => entry.id === `أجور ${period}`);
  assert.equal(month?.cash, 0, "owed wages have not left the box");
  assert.ok(!JSON.stringify(month).includes("سري") && !JSON.stringify(month).includes("staff"));
});

test("each customer has an account of their own", () => {
  const dues = (ledger: Ledger) =>
    customerAccounts(ledger).map(({ name, due }) => [name, due]);
  const sale = (party: string, qty: string) => ({ product: "1", qty, price: "100", pay: "credit", party });

  let ledger = run(sheetExample(), "sell", sale("أنس السري", "6"));
  ledger = run(ledger, "sell", sale("علا السرية", "2"));
  // The same person, spelt without the hamza and with a stray space.
  ledger = run(ledger, "sell", sale(" انس  السري ", "4"));
  assert.deepEqual(dues(ledger), [["أنس السري", 1000], ["علا السرية", 200]]);
  assert.equal(ledger.entries.at(-1)!.party, "أنس السري");

  // Others' debts do not make room for a larger payment.
  assert.throws(() => run(ledger, "collect", { party: "علا السرية", amount: "201" }), /أكبر مما على علا/);
  assert.throws(() => run(ledger, "collect", { party: "غريب", amount: "1" }), /لا دين/);
  assert.throws(() => run(ledger, "collect", { amount: "1" }), /اختر الزبون/);

  const cash = balance(ledger, "1100");
  ledger = run(ledger, "collect", { party: "علا السرية", amount: "200" });
  ledger = run(ledger, "collect", { party: "أنس السري", amount: "300" });
  assert.equal(balance(ledger, "1100"), cash + 500);
  ledger = run(ledger, "old_debt", { party: "قديم سري", amount: "50" });
  assert.equal(balance(ledger, "1100"), cash + 500, "an old debt is not cash");
  assert.deepEqual(dues(ledger), [["أنس السري", 700], ["قديم سري", 50], ["علا السرية", 0]]);
  assert.equal(
    dues(ledger).reduce((sum, [, due]) => sum + Number(due), 0),
    balance(ledger, "1200"),
  );

  // Cancelling the payment brings the debt back.
  const payment = ledger.entries.find((entry) => entry.kind === "collect")!;
  const undone = reverseEntry(ledger, payment.id, TODAY).ledger;
  assert.deepEqual(dues(undone)[1], ["علا السرية", 200]);

  // A misspelt cash sale leaves the list once it is cancelled.
  const typo = run(ledger, "sell", { ...sale("خطأ", "1"), pay: "cash" });
  assert.ok(dues(typo).some(([name]) => name === "خطأ"));
  const fixed = reverseEntry(typo, typo.entries.at(-1)!.id, TODAY).ledger;
  assert.ok(!dues(fixed).some(([name]) => name === "خطأ"));

  assert.ok(!JSON.stringify(publicEntries(undone)).includes("سري"));
});

test("balances on a past day leave out mistakes corrected later", () => {
  const on = (ledger: Ledger, date: string, amount: string) =>
    run(ledger, "donation_cash", { amount, date });
  let ledger = on(emptyLedger(), "2026-12-20", "900");
  ledger = on(ledger, "2026-12-28", "40");
  // Entered twice by mistake, then corrected a day after the chosen date.
  ledger = on(ledger, "2026-12-20", "900");
  ledger = reverseEntry(ledger, 3, TODAY).ledger;
  // Recorded late but dated earlier.
  ledger = on(ledger, "2026-12-10", "5");

  const cash = (date: string) => balance(ledgerAt(ledger, date), "1100");
  assert.equal(cash("2026-12-09"), 0);
  assert.equal(cash("2026-12-10"), 5);
  assert.equal(cash("2026-12-20"), 905);
  assert.equal(cash("2026-12-28"), 945);
  assert.equal(cash(TODAY), balance(ledger, "1100"));
  assert.deepEqual(
    ledgerAt(ledger, TODAY).entries.map((entry) => entry.date),
    ["2026-12-10", "2026-12-20", "2026-12-28"],
  );
});

test("equipment bought earlier joins the books without touching the box", () => {
  let ledger = run(emptyLedger(), "donation_cash", { amount: "500" });
  ledger = run(ledger, "buy_equipment", { detail: "ميزان", amount: "300", pay: "old" });
  assert.equal(balance(ledger, "1100"), 500);
  assert.equal(balance(ledger, "1510"), 300);
  assert.equal(balance(ledger, "3200"), -300);
  ledger = run(ledger, "buy_equipment", { detail: "صينية", amount: "100", pay: "cash" });
  assert.equal(balance(ledger, "1100"), 400);

  const missing = unlistedEquipment(ledger, [{ id: 1, name: "ميزان", qty: 1, note: "", entry: 2 }]);
  assert.deepEqual(missing.map((entry) => [equipmentName(entry), priceIn(entry)]), [["صينية", 100]]);
  assert.equal(equipmentName(ledger.entries[1]), "ميزان");
  const undone = reverseEntry(ledger, 3, TODAY).ledger;
  assert.deepEqual(unlistedEquipment(undone, []).map((entry) => entry.id), [2]);
});

test("equipment and recipes are checked before saving", () => {
  assert.deepEqual(readEquipment({ name: " ميزان ", qty: "٢", note: "" }), { name: "ميزان", qty: 2, note: "" });
  assert.throws(() => readEquipment({ name: "", qty: "1", note: "" }), /اسم/);
  assert.throws(() => readEquipment({ name: "ميزان", qty: "1.5", note: "" }), /عدداً صحيحاً/);

  const recipe = { name: "خلطة", pieces: "", method: "", ingredients: [{ name: "مادة", amount: "٥ كغ" }, { name: "", amount: " " }] };
  assert.deepEqual(readRecipe(recipe).ingredients, [{ name: "مادة", amount: "٥ كغ" }]);
  assert.equal(readRecipe({ ...recipe, pieces: "١٣٦" }).pieces, 136);
  assert.throws(() => readRecipe({ ...recipe, ingredients: [] }), /مادة واحدة/);
  assert.throws(() => readRecipe({ ...recipe, ingredients: [{ name: "مادة", amount: "" }] }), /مقدار «مادة»/);
});

test("WhatsApp links are for mobile numbers only", () => {
  assert.equal(whatsappHref("0947 511 335"), "https://wa.me/963947511335");
  assert.equal(whatsappHref("+963947511335"), "https://wa.me/963947511335");
  assert.equal(whatsappHref("٠٩٤٧٥١١٣٣٥"), "https://wa.me/963947511335");
  assert.equal(whatsappHref("7230250"), null);
  assert.equal(whatsappHref("011 7230250"), null);
});

test("numbers are read however they are typed", () => {
  for (const typed of ["1200", "1,200", "١٢٠٠", "١٬٢٠٠", " 1 200 "]) assert.equal(parseNumber(typed), 1200);
  assert.equal(parseNumber("١٢٫٥"), 12.5);
  assert.ok(Number.isNaN(parseNumber("")));
});

test("size and speed with ten thousand entries", () => {
  const base = sheetExample();
  const entries = Array.from({ length: 10_000 }, (_, i) => ({
    ...base.entries[i % base.entries.length],
    id: i + 1,
    memo: `بيع ${i} قطعة – قرص المحبة`,
    kind: "donation_cash" as const,
    lines: [
      { account: "1100", debit: 100 + ((i * 7919) % 5000), credit: 0 },
      { account: "4210", debit: 0, credit: 100 + ((i * 7919) % 5000) },
    ],
    batch: undefined, product: undefined, qty: undefined,
    party: `اسم ${i % 300}`,
    created_at: new Date(1.7e12 + i * 1e6).toISOString(),
  }));
  const big = { ...base, entries };
  const packed = gzipSync(JSON.stringify(big), { level: 9 }).length;
  const started = performance.now();
  computeState(big);
  const ms = performance.now() - started;
  console.log(`10,000 entries: ${Math.round(packed / 1024)} KB stored, ${ms.toFixed(0)} ms to total`);
  assert.ok(ms < 500);
  assert.ok(packed < 380_000, "ten thousand entries must fit the storage limit");
});

test("the Excel files are written", () => {
  let ledger = run(LIVE_LIKE, "buy_materials", { what: "raw", amount: "600", pay: "cash", detail: "طحين & <سمن>" });
  ledger = run(ledger, "start_batch", { product: "1", raw: "600", wages: "200", wages_from: "due" });
  ledger = run(ledger, "finish_batch", { batch: "1", qty: "80" });
  const file = ledgerWorkbook(ledger, TODAY);
  assert.equal(file.subarray(0, 2).toString(), "PK");
  if (process.env.XLSX_OUT) {
    writeFileSync(`${process.env.XLSX_OUT}/public.xlsx`, file);
    writeFileSync(`${process.env.XLSX_OUT}/admin.xlsx`, ledgerWorkbook(ledger, TODAY, true));
  }
});
