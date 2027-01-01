import { formatDollars, formatMoney, formatNumber, formatPacks, formatPieces, formatWhole, parseNumber } from "../format";
import {
  CASH,
  CASH_USD,
  CHARITY,
  COST_OF_SALES,
  DEPRECIATION,
  DEPRECIATION_TOTAL,
  DONATIONS_CASH,
  DONATIONS_IN_KIND,
  EQUIPMENT,
  EXCHANGE,
  FINISHED,
  OPENING,
  OTHER_EXPENSES,
  PACKAGING,
  PRINTING,
  RAW,
  RECEIVABLES,
  SALES,
  SPOILAGE,
  SUPPLIERS,
  SURPLUS,
  UNVERIFIED,
  WAGES_DUE,
  WIP,
} from "./chart";
import { knownName } from "./customers";
import { LedgerError, round2, type NewEntry } from "./engine";
import type { EntryKind, EntryLine, StockState } from "./types";

/**
 * The guided steps for people who are not accountants. Each one asks plain
 * questions and builds a balanced entry. The browser uses the same code to
 * preview the entry that the server uses to save it.
 */

export type OperationId =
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
  | "count_cash"
  | "buy_usd"
  | "sell_usd"
  | "count_usd"
  | "opening_stock"
  | "approve_opening"
  | "depreciation"
  | "close_year";

export type OperationContext = {
  today: string;
  balances: Record<string, number>;
  stock: Record<string, StockState>;
  products: {
    id: number;
    name: string;
    price: number;
    pack_size: number;
    pack_price: number;
  }[];
  /** Employees paid by the batch, and their wage for one. */
  staff: { id: number; name: string; wage: number }[];
  /** Known customers and what each owes. */
  customers: { name: string; due: number }[];
  /** Dollars held. */
  usd: number;
  /** The exchange rate used last, as a suggestion. */
  lastRate: number | null;
  openBatches: { id: number; name: string; product_id: number; cost: number }[];
  nextBatch: number;
  depreciationRate: number;
  batchesPerYear: number;
  /** Results still open at the end of each year that can be closed. */
  years: { year: number; results: Record<string, number> }[];
};

export type Field = {
  name: string;
  label: string;
  hint?: (context: OperationContext, values: Values) => string | null;
  type: "money" | "count" | "text" | "date" | "choice" | "product" | "batch" | "year" | "staff" | "customer" | "debtor";
  options?: { value: string; label: string }[];
  optional?: boolean;
  initial?: (context: OperationContext, values: Values) => string;
  /** Hide the field when the answers make it irrelevant. */
  when?: (values: Values, context: OperationContext) => boolean;
};

export type Values = Record<string, string>;

export type Operation = {
  id: OperationId;
  title: string;
  summary: string;
  group: "production" | "sales" | "purchases" | "giving" | "exchange" | "review";
  steps: { title: string; fields: Field[] }[];
  build: (context: OperationContext, values: Values) => Built;
};

type Built = NewEntry & { plain: string[] };

export const OPERATION_GROUPS: { id: Operation["group"]; title: string }[] = [
  { id: "production", title: "الإنتاج" },
  { id: "sales", title: "البيع والقبض" },
  { id: "purchases", title: "الشراء والدفع" },
  { id: "giving", title: "التبرعات والعمل الخيري" },
  { id: "exchange", title: "الدولار والتصريف" },
  { id: "review", title: "المطابقة والجرد" },
];

const dr = (account: string, amount: number): EntryLine => ({
  account,
  debit: round2(amount),
  credit: 0,
});
const cr = (account: string, amount: number): EntryLine => ({
  account,
  debit: 0,
  credit: round2(amount),
});
/** Drops lines the person left at zero. */
const lines = (...all: EntryLine[]) =>
  all.filter((line) => line.debit > 0 || line.credit > 0);

const text = (values: Values, name: string) => (values[name] ?? "").trim();

function amount(values: Values, name: string, label: string, optional = false) {
  const raw = text(values, name);
  if (!raw && optional) return 0;
  const value = parseNumber(raw);
  if (!Number.isFinite(value) || value < 0 || (!optional && value === 0)) {
    throw new LedgerError(`أدخل ${label} كرقم أكبر من صفر.`);
  }
  return round2(value);
}

function count(values: Values, name: string, label: string) {
  const value = amount(values, name, label);
  if (!Number.isInteger(value)) throw new LedgerError(`${label} يجب أن يكون عدداً صحيحاً.`);
  return value;
}

function product(context: OperationContext, values: Values) {
  const found = context.products.find((item) => String(item.id) === values.product);
  if (!found) throw new LedgerError("اختر المنتج.");
  return found;
}

function openBatch(context: OperationContext, values: Values) {
  const found = context.openBatches.find((item) => String(item.id) === values.batch);
  if (!found) throw new LedgerError("اختر عياراً مفتوحاً.");
  return found;
}

function stockOf(context: OperationContext, productId: string | number | undefined) {
  return context.stock[String(productId)] ?? { qty: 0, cost: 0, sold: 0 };
}

/** Average cost of `qty` pieces; the last piece takes whatever is left. */
function costOf(stock: StockState, qty: number) {
  return qty === stock.qty ? stock.cost : round2((stock.cost / stock.qty) * qty);
}

function takeFromStock(context: OperationContext, productId: number, name: string, qty: number) {
  const stock = stockOf(context, productId);
  if (stock.qty < qty) {
    throw new LedgerError(
      stock.qty <= 0
        ? `لا توجد قطع مسجّلة من «${name}». أنهِ عياراً منه، أو سجّل الموجود عندك من «جرد البضاعة الموجودة».`
        : `الموجود من «${name}» هو ${formatPieces(stock.qty)} فقط.`,
    );
  }
  return costOf(stock, qty);
}

const common = (values: Values) => ({
  date: values.date,
  ...(text(values, "party") ? { party: text(values, "party") } : {}),
  ...(text(values, "note") ? { note: text(values, "note") } : {}),
});

const withDetail = (base: string, detail: string) => (detail ? `${base}: ${detail}` : base);

// --- Shared fields ---

const dateField: Field = {
  name: "date",
  label: "التاريخ",
  type: "date",
  initial: (context) => context.today,
};
const noteField: Field = {
  name: "note",
  label: "ملاحظة خاصة",
  type: "text",
  optional: true,
  hint: () => "لا تظهر للزوار.",
};
const detailField = (label: string, placeholder: string): Field => ({
  name: "detail",
  label,
  type: "text",
  optional: true,
  hint: () => `${placeholder} يظهر هذا الوصف للزوار.`,
});
const partyField = (label: string, when?: Field["when"], optional = true): Field => ({
  name: "party",
  label,
  type: "text",
  optional,
  hint: () => "الاسم خاص بالإدارة ولا يظهر للزوار.",
  ...(when ? { when } : {}),
});
const customerField = (label: string, optional = false): Field => ({
  ...partyField(label, undefined, optional),
  type: "customer",
});

/** The customer under the name the books already use, and what they owe. */
function customerOf(context: OperationContext, values: Values) {
  const name = knownName(context.customers.map((item) => item.name), text(values, "party"));
  return { name, due: context.customers.find((item) => item.name === name)?.due ?? 0 };
}

const owes = (name: string, due: number) =>
  due > 0 ? `يصبح مجموع ما على ${name} ${formatMoney(due)}.` : `لا يبقى شيء على ${name}.`;

const choice = (
  name: string,
  label: string,
  options: [string, string][],
  when?: Field["when"],
): Field => ({
  name,
  label,
  type: "choice",
  options: options.map(([value, optionLabel]) => ({ value, label: optionLabel })),
  initial: () => options[0][0],
  ...(when ? { when } : {}),
});
const money = (
  name: string,
  label: string,
  extra: Partial<Field> = {},
): Field => ({ name, label, type: "money", ...extra });

const available = (code: string) => (context: OperationContext) =>
  `الموجود في المخزون: ${formatMoney(context.balances[code] ?? 0)}`;
const cashHint = (context: OperationContext) =>
  `في الصندوق الآن: ${formatMoney(context.balances[CASH] ?? 0)}`;
const onCredit = (values: Values) => values.pay === "credit";

const productOf = (context: OperationContext, values: Values) =>
  context.products.find((item) => String(item.id) === values.product);

const usdHint = (context: OperationContext) =>
  `في صندوق الدولار الآن: ${formatDollars(context.usd)}`;

// Two zeros were dropped from the pound. A rate this high is an old-pound one
// and would inflate the books a hundredfold.
const OLD_POUND_RATE = 2000;

const rateField = (when?: Field["when"]): Field =>
  money("rate", "سعر الدولار الواحد بالليرة الجديدة", {
    initial: (context) => (context.lastRate ? String(context.lastRate) : ""),
    hint: (_context, values) => {
      const total = parseNumber(values.usd) * parseNumber(values.rate);
      return total > 0
        ? `المجموع: ${formatMoney(round2(total))}.`
        : "السعر الفعلي وقت العملية بعد حذف صفرين. مثال: ١٢٬٠٠٠ قديمة تُكتب ١٢٠.";
    },
    ...(when ? { when } : {}),
  });

function dollars(values: Values) {
  const usd = amount(values, "usd", "عدد الدولارات");
  const rate = amount(values, "rate", "سعر الدولار");
  if (rate >= OLD_POUND_RATE) {
    throw new LedgerError(
      `يبدو أن السعر ${formatNumber(rate)} بالليرة القديمة. احذف منه صفرين.`,
    );
  }
  return { usd, rate, value: round2(usd * rate) };
}

/** What `usd` dollars cost when they came in; the last ones take the rest. */
function dollarCost(context: OperationContext, usd: number) {
  if (usd > context.usd) {
    throw new LedgerError(`الموجود في صندوق الدولار ${formatDollars(context.usd)} فقط.`);
  }
  const cost = context.balances[CASH_USD] ?? 0;
  return usd === context.usd ? cost : round2((cost / context.usd) * usd);
}

/** One batch's share of a year's equipment wear; 0 until the settings are set. */
export function wearPerBatch(context: OperationContext) {
  if (context.batchesPerYear <= 0) return 0;
  const equipment = context.balances[EQUIPMENT] ?? 0;
  const left = equipment + (context.balances[DEPRECIATION_TOTAL] ?? 0);
  return round2(
    Math.max(
      0,
      Math.min(left, (equipment * context.depreciationRate) / 100 / context.batchesPerYear),
    ),
  );
}

const staffField = (preselected: boolean): Field => ({
  name: "staff",
  label: "من عمل على هذا العيار؟",
  type: "staff",
  optional: true,
  initial: (context) =>
    preselected ? context.staff.map((person) => person.id).join(",") : "",
  hint: (context, values) => {
    const total = round2(chosenStaff(context, values).reduce((sum, { wage }) => sum + wage, 0));
    return total > 0
      ? `تُضاف ${formatMoney(total)} إلى حساباتهم، وتُدفع لاحقاً من صفحة الموظفين.`
      : "لم تختر أحداً، فلا يُسجَّل أجر لأي موظف.";
  },
  when: (_values, context) => context.staff.length > 0,
});

function chosenStaff(context: OperationContext, values: Values) {
  return text(values, "staff")
    .split(",")
    .filter(Boolean)
    .map((id) => {
      const person = context.staff.find((item) => String(item.id) === id);
      if (!person) throw new LedgerError("تغيّرت قائمة الموظفين. حدّث الصفحة وأعد المحاولة.");
      return person;
    });
}

const batchCostFields = (allStaff: boolean): Field[] => [
  money("raw", "قيمة المواد الأولية المستعملة", { optional: true, hint: available(RAW) }),
  money("packaging", "قيمة مواد التغليف المستعملة", { optional: true, hint: available(PACKAGING) }),
  staffField(allStaff),
  money("wages", "أجور لعاملين غير مسجّلين كموظفين", { optional: true }),
  choice(
    "wages_from",
    "كيف تُدفع هذه الأجور؟",
    [
      ["due", "لاحقاً مع الرواتب"],
      ["cash", "دُفعت الآن من الصندوق"],
    ],
    (values) => parseNumber(values.wages) > 0,
  ),
];

function batchCosts(context: OperationContext, values: Values) {
  const staff = chosenStaff(context, values).filter(({ wage }) => wage > 0);
  const staffPay = round2(staff.reduce((sum, { wage }) => sum + wage, 0));
  const raw = amount(values, "raw", "قيمة المواد الأولية", true);
  const packaging = amount(values, "packaging", "قيمة مواد التغليف", true);
  const wages = amount(values, "wages", "الأجور", true);
  const wear = amount(values, "wear", "حصة المعدات", true);
  const total = round2(raw + packaging + staffPay + wages + wear);
  if (total === 0) throw new LedgerError("أدخل تكلفة واحدة على الأقل: مواد أو أجور.");
  const paidNow = values.wages_from === "cash" ? wages : 0;
  return {
    total,
    lines: lines(
      dr(WIP, total),
      cr(RAW, raw),
      cr(PACKAGING, packaging),
      cr(WAGES_DUE, staffPay + wages - paidNow),
      cr(CASH, paidNow),
      cr(DEPRECIATION_TOTAL, wear),
    ),
    people:
      staff.length > 0
        ? {
            staff: staff.map(({ id, wage }) => ({ id, amount: wage })),
            party: staff.map(({ name }) => name).join("، "),
          }
        : {},
    plain: [
      raw + packaging > 0 && `تخرج من المخزون مواد بقيمة ${formatMoney(round2(raw + packaging))}.`,
      ...staff.map(({ name, wage }) => `يُضاف ${formatMoney(wage)} إلى حساب ${name}.`),
      wages > 0 &&
        (paidNow > 0
          ? `تُدفع أجور ${formatMoney(wages)} من الصندوق.`
          : `تُسجَّل أجور ${formatMoney(wages)} مستحقةً، وتُدفع من صفحة الموظفين.`),
      wear > 0 && `يتحمّل العيار ${formatMoney(wear)} من استهلاك المعدات.`,
    ].filter((line): line is string => Boolean(line)),
  };
}

const simple = (
  kind: EntryKind,
  values: Values,
  memo: string,
  entryLines: EntryLine[],
  plain: string[],
): Built => ({
  draft: { ...common(values), kind, memo, lines: entryLines },
  plain,
});

/** Where the price of equipment came from. */
export const EQUIPMENT_PAYMENTS: [string, string][] = [
  ["cash", "دُفع الآن من الصندوق"],
  ["credit", "على الحساب، يُدفع لاحقاً"],
  ["old", "اشتُري من قبل، ولا يُخصم من الصندوق"],
];

export const OPERATIONS: Operation[] = [
  {
    id: "start_batch",
    title: "بدء عيار جديد",
    summary: "اختر المنتج وسجّل ما استعملته من مواد وأجور.",
    group: "production",
    steps: [
      {
        title: "ماذا ستصنع؟",
        fields: [
          { name: "product", label: "المنتج", type: "product" },
          {
            name: "name",
            label: "اسم العيار",
            type: "text",
            initial: (context) => `عيار ${formatWhole(context.nextBatch)}`,
          },
          dateField,
        ],
      },
      {
        title: "كم كلّف؟",
        fields: [
          ...batchCostFields(true),
          money("wear", "حصة العيار من استهلاك المعدات", {
            optional: true,
            initial: (context) => {
              const wear = wearPerBatch(context);
              return wear > 0 ? String(wear) : "";
            },
            hint: (context) =>
              context.batchesPerYear > 0
                ? `محسوبة على ${formatNumber(context.depreciationRate)}٪ سنوياً و${formatWhole(context.batchesPerYear)} عيار في السنة.`
                : "تُحسب تلقائياً بعد تحديد عدد العيارات في السنة من «الإعدادات».",
          }),
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const item = product(context, values);
      const name = text(values, "name") || `عيار ${formatWhole(context.nextBatch)}`;
      const costs = batchCosts(context, values);
      return {
        draft: {
          ...common(values),
          ...costs.people,
          kind: "start_batch",
          memo: `بدء ${name} – ${item.name}`,
          lines: costs.lines,
        },
        batch: {
          name,
          product_id: item.id,
          product_name: item.name,
          started_on: values.date,
        },
        plain: [...costs.plain, `تكلفة «${name}» حتى الآن ${formatMoney(costs.total)}.`],
      };
    },
  },
  {
    id: "add_batch_cost",
    title: "إضافة تكلفة لعيار",
    summary: "مواد أو أجور زادت على عيار لم ينتهِ.",
    group: "production",
    steps: [
      {
        title: "أي عيار، وما الذي زاد؟",
        fields: [
          { name: "batch", label: "العيار", type: "batch" },
          ...batchCostFields(false),
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const batch = openBatch(context, values);
      const costs = batchCosts(context, values);
      return {
        draft: {
          ...common(values),
          ...costs.people,
          kind: "add_batch_cost",
          memo: `تكلفة إضافية على ${batch.name}`,
          lines: costs.lines,
          batch: batch.id,
        },
        plain: [
          ...costs.plain,
          `تصبح تكلفة «${batch.name}» ${formatMoney(round2(batch.cost + costs.total))}.`,
        ],
      };
    },
  },
  {
    id: "finish_batch",
    title: "إنهاء عيار",
    summary: "أدخل عدد القطع الجاهزة لتُحسب تكلفة القطعة.",
    group: "production",
    steps: [
      {
        title: "كم قطعة جهزت؟",
        fields: [
          { name: "batch", label: "العيار", type: "batch" },
          {
            name: "qty",
            label: "عدد القطع الجاهزة للبيع",
            type: "count",
            hint: () => "لا تحسب القطع التي تلفت؛ تكلفتها تتوزع على القطع السليمة.",
          },
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const batch = openBatch(context, values);
      const qty = count(values, "qty", "عدد القطع");
      return {
        draft: {
          ...common(values),
          kind: "finish_batch",
          memo: `إنهاء ${batch.name}: ${formatPieces(qty)} جاهزة`,
          lines: lines(dr(FINISHED, batch.cost), cr(WIP, batch.cost)),
          batch: batch.id,
          product: batch.product_id,
          qty,
        },
        plain: [
          `تدخل ${formatPieces(qty)} إلى مخزون المنتجات الجاهزة.`,
          `كلّفت القطعة الواحدة ${formatMoney(round2(batch.cost / qty))}.`,
        ],
      };
    },
  },
  {
    id: "spoil_stock",
    title: "تسجيل تالف",
    summary: "مواد أو أقراص تلفت ولم تعد تصلح.",
    group: "production",
    steps: [
      {
        title: "ما الذي تلف؟",
        fields: [
          choice("what", "نوع التالف", [
            ["product", "منتجات جاهزة"],
            ["raw", "مواد أولية"],
            ["packaging", "مواد تغليف"],
          ]),
          { name: "product", label: "المنتج", type: "product", when: (v) => v.what === "product" },
          {
            name: "qty",
            label: "عدد القطع التالفة",
            type: "count",
            when: (v) => v.what === "product",
            hint: (context, v) =>
              v.product ? `الموجود: ${formatPieces(stockOf(context, v.product).qty)}` : null,
          },
          money("amount", "قيمة المواد التالفة", {
            when: (v) => v.what !== "product",
            hint: (context, v) => available(v.what === "packaging" ? PACKAGING : RAW)(context),
          }),
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      if (values.what === "product") {
        const item = product(context, values);
        const qty = count(values, "qty", "عدد القطع");
        const cost = takeFromStock(context, item.id, item.name, qty);
        return {
          draft: {
            ...common(values),
            kind: "spoil_stock",
            memo: `تلف ${formatPieces(qty)} – ${item.name}`,
            lines: lines(dr(SPOILAGE, cost), cr(FINISHED, cost)),
            product: item.id,
            qty: -qty,
          },
          plain: [`تخرج ${formatPieces(qty)} من المخزون، وتُسجَّل خسارة ${formatMoney(cost)}.`],
        };
      }
      const value = amount(values, "amount", "القيمة");
      const isPackaging = values.what === "packaging";
      return simple(
        "spoil_stock",
        values,
        isPackaging ? "تلف مواد تغليف" : "تلف مواد أولية",
        lines(dr(SPOILAGE, value), cr(isPackaging ? PACKAGING : RAW, value)),
        [`تخرج مواد بقيمة ${formatMoney(value)} من المخزون وتُسجَّل خسارة.`],
      );
    },
  },
  {
    id: "sell",
    title: "تسجيل بيع",
    summary: "بيع نقدي أو على الحساب لنقطة بيع.",
    group: "sales",
    steps: [
      {
        title: "ماذا بعت؟",
        fields: [
          { name: "product", label: "المنتج", type: "product" },
          choice(
            "unit",
            "كيف بيعت؟",
            [
              ["piece", "بالقطعة"],
              ["pack", "بالكيس"],
            ],
            (values, context) => (productOf(context, values)?.pack_size ?? 0) > 0,
          ),
          {
            name: "qty",
            label: "العدد",
            type: "count",
            hint: (context, values) => {
              const item = productOf(context, values);
              if (!item) return null;
              const pack =
                values.unit === "pack" && item.pack_size > 0
                  ? `اكتب عدد الأكياس، في الكيس ${formatPieces(item.pack_size)}. `
                  : "";
              return `${pack}الموجود: ${formatPieces(stockOf(context, item.id).qty)}`;
            },
          },
          money("price", "السعر للقطعة أو للكيس", {
            initial: (context, values) => {
              const item = productOf(context, values);
              const price =
                values.unit === "pack" && item?.pack_size ? item.pack_price : item?.price;
              return price ? String(price) : "";
            },
          }),
        ],
      },
      {
        title: "كيف دُفع الثمن؟",
        fields: [
          choice("pay", "الدفع", [
            ["cash", "نقداً، دخل الصندوق"],
            ["credit", "على الحساب، يُدفع لاحقاً"],
          ]),
          customerField("الزبون أو نقطة البيع", true),
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const item = product(context, values);
      const sold = count(values, "qty", "العدد");
      const byPack = values.unit === "pack" && item.pack_size > 0;
      const qty = byPack ? sold * item.pack_size : sold;
      const price = amount(values, "price", "السعر");
      if (onCredit(values) && !text(values, "party")) {
        throw new LedgerError("اكتب اسم الزبون لتعرف لاحقاً من عليه المبلغ.");
      }
      const cost = takeFromStock(context, item.id, item.name, qty);
      const total = round2(sold * price);
      const profit = round2(total - cost);
      const customer = customerOf(context, values);
      return {
        draft: {
          ...common({ ...values, party: customer.name }),
          kind: "sell",
          memo: `بيع ${byPack ? `${formatPacks(sold)} (${formatPieces(qty)})` : formatPieces(qty)} – ${item.name}`,
          lines: lines(
            dr(onCredit(values) ? RECEIVABLES : CASH, total),
            cr(SALES, total),
            dr(COST_OF_SALES, cost),
            cr(FINISHED, cost),
          ),
          product: item.id,
          qty: -qty,
        },
        plain: [
          onCredit(values)
            ? `يُضاف ${formatMoney(total)} إلى حساب الزبون. ${owes(customer.name, round2(customer.due + total))}`
            : `يدخل الصندوق ${formatMoney(total)}.`,
          profit >= 0
            ? `كلّف صنع هذه القطع ${formatMoney(cost)}، فالربح ${formatMoney(profit)}.`
            : `كلّف صنع هذه القطع ${formatMoney(cost)}، فالخسارة ${formatMoney(-profit)}.`,
        ],
      };
    },
  },
  {
    id: "collect",
    title: "قبض من زبون",
    summary: "زبون دفع ثمن بضاعة أخذها سابقاً.",
    group: "sales",
    steps: [
      {
        title: "كم قبضت؟",
        fields: [
          {
            name: "party",
            label: "من دفع؟",
            type: "debtor",
            hint: (context) =>
              context.customers.some((item) => item.due > 0)
                ? null
                : "لا دين مسجّلاً على أحد. سجّل البيع على الحساب أو الدين القديم أولاً.",
          },
          money("amount", "المبلغ المقبوض", {
            initial: (context, values) => {
              const { due } = customerOf(context, values);
              return due > 0 ? String(due) : "";
            },
            hint: (context, values) => {
              const { due } = customerOf(context, values);
              return due > 0 ? `عليه ${formatMoney(due)}. إن دفع جزءاً منه فاكتب ما دفعه فقط.` : null;
            },
          }),
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const value = amount(values, "amount", "المبلغ");
      const { name, due } = customerOf(context, values);
      if (!name) throw new LedgerError("اختر الزبون الذي دفع.");
      if (due <= 0) throw new LedgerError(`لا دين مسجّلاً على ${name}.`);
      if (value > due) {
        throw new LedgerError(`المبلغ أكبر مما على ${name} (${formatMoney(due)}).`);
      }
      return simple(
        "collect",
        { ...values, party: name },
        "قبض ثمن مبيعات سابقة",
        lines(dr(CASH, value), cr(RECEIVABLES, value)),
        [`يدخل الصندوق ${formatMoney(value)}.`, owes(name, round2(due - value))],
      );
    },
  },
  {
    id: "old_debt",
    title: "دين قديم على زبون",
    summary: "بضاعة أخذها قبل النظام ولم يدفع ثمنها.",
    group: "sales",
    steps: [
      {
        title: "من عليه الدين؟",
        fields: [
          customerField("الزبون أو نقطة البيع"),
          money("amount", "المبلغ الذي عليه", {
            hint: () => "بالليرة الجديدة: احذف صفرين من المبلغ القديم.",
          }),
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const value = amount(values, "amount", "المبلغ");
      const { name, due } = customerOf(context, values);
      if (!name) throw new LedgerError("اكتب اسم الزبون لتعرف لاحقاً من عليه المبلغ.");
      return simple(
        "old_debt",
        { ...values, party: name },
        "رصيد افتتاحي: ثمن بضاعة بيعت قبل النظام ولم يُقبض",
        lines(dr(RECEIVABLES, value), cr(OPENING, value)),
        [owes(name, round2(due + value)), "لا يتغير الصندوق الآن. يزيد عندما تسجّل القبض."],
      );
    },
  },
  {
    id: "buy_materials",
    title: "شراء مواد",
    summary: "طحين وسمن وسكر، أو أكياس وعلب.",
    group: "purchases",
    steps: [
      {
        title: "ماذا اشتريت؟",
        fields: [
          choice("what", "نوع المواد", [
            ["raw", "مواد أولية (طحين، سمن، سكر...)"],
            ["packaging", "تعبئة وتغليف (أكياس، علب...)"],
          ]),
          money("amount", "المبلغ الكامل", { hint: cashHint }),
          detailField("ما هي المواد؟", "مثال: ٥٠ كغ طحين."),
          choice("pay", "الدفع", [
            ["cash", "دُفع الآن من الصندوق"],
            ["credit", "على الحساب، يُدفع لاحقاً"],
          ]),
          partyField("اسم المورد", onCredit),
          dateField,
          noteField,
        ],
      },
    ],
    build: (_context, values) => {
      const value = amount(values, "amount", "المبلغ");
      const isPackaging = values.what === "packaging";
      return simple(
        "buy_materials",
        values,
        withDetail(isPackaging ? "شراء مواد تغليف" : "شراء مواد أولية", text(values, "detail")),
        lines(
          dr(isPackaging ? PACKAGING : RAW, value),
          cr(onCredit(values) ? SUPPLIERS : CASH, value),
        ),
        [
          `يزيد المخزون بقيمة ${formatMoney(value)}.`,
          onCredit(values) ? "يصبح المبلغ ديناً للمورد." : `ينقص الصندوق ${formatMoney(value)}.`,
        ],
      );
    },
  },
  {
    id: "buy_equipment",
    title: "شراء معدات",
    summary: "فرن أو أدوات تُستعمل لفترة طويلة.",
    group: "purchases",
    steps: [
      {
        title: "ماذا اشتريت؟",
        fields: [
          { ...detailField("اسم المعدات", "مثال: فرن غاز."), optional: false },
          money("amount", "الثمن", { hint: cashHint }),
          choice("pay", "الدفع", EQUIPMENT_PAYMENTS),
          partyField("اسم المورد", onCredit),
          dateField,
          noteField,
        ],
      },
    ],
    build: (_context, values) => {
      const value = amount(values, "amount", "الثمن");
      const isOld = values.pay === "old";
      const detail = text(values, "detail");
      if (!detail) throw new LedgerError("اكتب اسم المعدات.");
      return simple(
        "buy_equipment",
        values,
        isOld ? `رصيد افتتاحي: معدات موجودة من قبل: ${detail}` : `شراء معدات: ${detail}`,
        lines(dr(EQUIPMENT, value), cr(isOld ? OPENING : onCredit(values) ? SUPPLIERS : CASH, value)),
        [
          `تزيد معدات المبادرة بقيمة ${formatMoney(value)}.`,
          isOld
            ? "لا يتغير الصندوق."
            : onCredit(values)
              ? "يصبح المبلغ ديناً للمورد."
              : `ينقص الصندوق ${formatMoney(value)}.`,
        ],
      );
    },
  },
  {
    id: "pay_supplier",
    title: "دفع لمورد",
    summary: "سداد ثمن بضاعة اشتريتها على الحساب.",
    group: "purchases",
    steps: [
      {
        title: "كم دفعت؟",
        fields: [
          money("amount", "المبلغ المدفوع", {
            hint: (context) => `مجموع ما للموردين: ${formatMoney(-(context.balances[SUPPLIERS] ?? 0))}`,
          }),
          partyField("اسم المورد", undefined, false),
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const value = amount(values, "amount", "المبلغ");
      const due = round2(-(context.balances[SUPPLIERS] ?? 0));
      if (value > due) {
        throw new LedgerError(`المبلغ أكبر من مجموع ما للموردين (${formatMoney(due)}).`);
      }
      return simple("pay_supplier", values, "سداد ثمن مشتريات سابقة", lines(dr(SUPPLIERS, value), cr(CASH, value)), [
        `ينقص الصندوق ${formatMoney(value)} وينقص الدين بالمقدار نفسه.`,
      ]);
    },
  },
  {
    id: "pay_expense",
    title: "دفع مصروف",
    summary: "غاز، توصيل، مطبوعات وغيرها.",
    group: "purchases",
    steps: [
      {
        title: "على ماذا صُرف؟",
        fields: [
          choice("what", "نوع المصروف", [
            ["other", "تشغيل: غاز، كهرباء، توصيل"],
            ["printing", "مطبوعات: بطاقات، ملصقات"],
          ]),
          money("amount", "المبلغ", { hint: cashHint }),
          detailField("وصف المصروف", "مثال: تعبئة جرة غاز."),
          dateField,
          noteField,
        ],
      },
    ],
    build: (_context, values) => {
      const value = amount(values, "amount", "المبلغ");
      const isPrinting = values.what === "printing";
      return simple(
        "pay_expense",
        values,
        withDetail(isPrinting ? "مصروف مطبوعات" : "مصروف تشغيل", text(values, "detail")),
        lines(dr(isPrinting ? PRINTING : OTHER_EXPENSES, value), cr(CASH, value)),
        [`ينقص الصندوق ${formatMoney(value)} ويُسجَّل مصروفاً.`],
      );
    },
  },
  {
    id: "donation_cash",
    title: "تبرع نقدي",
    summary: "مبلغ وصل من متبرع.",
    group: "giving",
    steps: [
      {
        title: "كم وصل؟",
        fields: [
          choice("currency", "العملة", [
            ["syp", "ليرة سورية جديدة"],
            ["usd", "دولار"],
          ]),
          money("amount", "مبلغ التبرع", { when: (values) => values.currency !== "usd" }),
          money("usd", "عدد الدولارات", { when: (values) => values.currency === "usd" }),
          rateField((values) => values.currency === "usd"),
          partyField("اسم المتبرع"),
          detailField("وصف", "مثال: تبرع لشراء خلاط."),
          dateField,
          noteField,
        ],
      },
    ],
    build: (_context, values) => {
      if (values.currency === "usd") {
        const { usd, rate, value } = dollars(values);
        return {
          draft: {
            ...common(values),
            kind: "donation_cash",
            memo: withDetail(`تبرع نقدي ${formatDollars(usd)}`, text(values, "detail")),
            lines: lines(dr(CASH_USD, value), cr(DONATIONS_CASH, value)),
            usd,
            rate,
          },
          plain: [
            `يدخل صندوق الدولار ${formatDollars(usd)} وتبقى بالدولار حتى تصرّفها.`,
            `تُسجَّل في الدفتر تبرعاً بقيمة ${formatMoney(value)} حسب سعر اليوم.`,
          ],
        };
      }
      const value = amount(values, "amount", "المبلغ");
      return simple(
        "donation_cash",
        values,
        withDetail("تبرع نقدي", text(values, "detail")),
        lines(dr(CASH, value), cr(DONATIONS_CASH, value)),
        [`يدخل الصندوق ${formatMoney(value)} ويُسجَّل تبرعاً.`],
      );
    },
  },
  {
    id: "donation_in_kind",
    title: "تبرع عيني",
    summary: "مواد أو معدات أو خدمة بدل المال.",
    group: "giving",
    steps: [
      {
        title: "ماذا قُدّم؟",
        fields: [
          choice("what", "نوع التبرع", [
            ["raw", "مواد أولية"],
            ["packaging", "مواد تغليف"],
            ["equipment", "معدات أصبحت ملكاً للمبادرة"],
            ["service", "خدمة أو إعارة (توصيل، أدوات مؤقتة...)"],
          ]),
          { ...detailField("وصف التبرع", "مثال: ١٠ كغ سمن."), optional: false },
          money("amount", "القيمة التقديرية", {
            optional: true,
            hint: () => "كم كنت ستدفع لو اشتريته؟ إن تركتها فارغة سُجّل التبرع بلا قيمة مالية.",
          }),
          partyField("اسم المتبرع"),
          dateField,
          noteField,
        ],
      },
    ],
    build: (_context, values) => {
      const value = amount(values, "amount", "القيمة", true);
      const detail = text(values, "detail");
      if (!detail) throw new LedgerError("اكتب وصف التبرع.");
      const account =
        { raw: RAW, packaging: PACKAGING, equipment: EQUIPMENT }[values.what] ?? OTHER_EXPENSES;
      return simple(
        "donation_in_kind",
        values,
        `تبرع عيني: ${detail}`,
        lines(dr(account, value), cr(DONATIONS_IN_KIND, value)),
        value > 0
          ? [`يُسجَّل تبرع بقيمة ${formatMoney(value)}. لا يتغير الصندوق.`]
          : ["يظهر التبرع في السجل بلا قيمة، ولا يتغير أي حساب."],
      );
    },
  },
  {
    id: "charity",
    title: "صرف على العمل الخيري",
    summary: "مساعدة عائلة أو تمويل مشروع.",
    group: "giving",
    steps: [
      {
        title: "كم صُرف ولماذا؟",
        fields: [
          money("amount", "المبلغ", { hint: cashHint }),
          { ...detailField("وصف", "مثال: ماكينة خياطة لعائلة. لا تكتب اسم العائلة."), optional: false },
          partyField("اسم المستفيد"),
          dateField,
          noteField,
        ],
      },
    ],
    build: (_context, values) => {
      const value = amount(values, "amount", "المبلغ");
      const detail = text(values, "detail");
      if (!detail) throw new LedgerError("اكتب وصفاً للمساعدة.");
      return simple("charity", values, `عمل خيري: ${detail}`, lines(dr(CHARITY, value), cr(CASH, value)), [
        `ينقص الصندوق ${formatMoney(value)} ويُسجَّل عملاً خيرياً.`,
      ]);
    },
  },
  {
    id: "give_products",
    title: "توزيع منتجات مجاناً",
    summary: "أقراص وُزّعت على محتاجين.",
    group: "giving",
    steps: [
      {
        title: "ماذا وزّعت؟",
        fields: [
          { name: "product", label: "المنتج", type: "product" },
          {
            name: "qty",
            label: "عدد القطع",
            type: "count",
            hint: (context, values) =>
              values.product
                ? `الموجود: ${formatPieces(stockOf(context, values.product).qty)}`
                : null,
          },
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const item = product(context, values);
      const qty = count(values, "qty", "عدد القطع");
      const cost = takeFromStock(context, item.id, item.name, qty);
      return {
        draft: {
          ...common(values),
          kind: "give_products",
          memo: `توزيع ${formatPieces(qty)} مجاناً – ${item.name}`,
          lines: lines(dr(CHARITY, cost), cr(FINISHED, cost)),
          product: item.id,
          qty: -qty,
        },
        plain: [`تخرج ${formatPieces(qty)} بتكلفة ${formatMoney(cost)} وتُسجَّل عملاً خيرياً.`],
      };
    },
  },
  {
    id: "buy_usd",
    title: "تصريف من سوري إلى دولار",
    summary: "دفعت ليرات وأخذت دولارات.",
    group: "exchange",
    steps: [
      {
        title: "كم دولاراً أخذت وبأي سعر؟",
        fields: [
          money("usd", "عدد الدولارات التي أخذتها", { hint: cashHint }),
          rateField(),
          dateField,
          noteField,
        ],
      },
    ],
    build: (_context, values) => {
      const { usd, rate, value } = dollars(values);
      return {
        draft: {
          ...common(values),
          kind: "buy_usd",
          memo: `تصريف: شراء ${formatDollars(usd)}`,
          lines: lines(dr(CASH_USD, value), cr(CASH, value)),
          usd,
          rate,
        },
        plain: [
          `يخرج ${formatMoney(value)} من صندوق الليرة.`,
          `يدخل ${formatDollars(usd)} إلى صندوق الدولار.`,
        ],
      };
    },
  },
  {
    id: "sell_usd",
    title: "تصريف من دولار إلى سوري",
    summary: "ينقل المبلغ إلى صندوق الليرة لتصرف منه.",
    group: "exchange",
    steps: [
      {
        title: "كم دولاراً صرّفت وبأي سعر؟",
        fields: [
          money("usd", "عدد الدولارات التي صرّفتها", { hint: usdHint }),
          rateField(),
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const { usd, rate, value } = dollars(values);
      const cost = dollarCost(context, usd);
      const gain = round2(value - cost);
      return {
        draft: {
          ...common(values),
          kind: "sell_usd",
          memo: `تصريف: بيع ${formatDollars(usd)}`,
          lines: lines(
            dr(CASH, value),
            cr(CASH_USD, cost),
            gain > 0 ? cr(EXCHANGE, gain) : dr(EXCHANGE, -gain),
          ),
          usd: -usd,
          rate,
        },
        plain: [
          `يخرج ${formatDollars(usd)} من صندوق الدولار.`,
          `يدخل ${formatMoney(value)} إلى صندوق الليرة.`,
          ...(gain === 0
            ? []
            : [
                `كانت مسجّلة بقيمة ${formatMoney(cost)}، ففرق السعر ${gain > 0 ? "ربح" : "خسارة"} ${formatMoney(Math.abs(gain))}.`,
              ]),
        ],
      };
    },
  },
  {
    id: "count_usd",
    title: "مطابقة صندوق الدولار",
    summary: "عُدّ الدولارات وصحّح العدد المسجّل إن اختلف.",
    group: "exchange",
    steps: [
      {
        title: "كم دولاراً موجود فعلاً؟",
        fields: [
          money("usd", "عدد الدولارات بعد العدّ", { hint: usdHint }),
          rateField(),
          choice("reason", "سبب الفرق على الأغلب", [
            ["before", "أمور قديمة قبل هذا النظام"],
            ["sales", "مبيعات لم تُسجَّل"],
            ["expense", "مصاريف لم تُسجَّل"],
          ]),
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      if (!text(values, "usd")) throw new LedgerError("أدخل عدد الدولارات، ولو كان صفراً.");
      const actual = amount(values, "usd", "عدد الدولارات", true);
      const diff = round2(actual - context.usd);
      if (diff === 0) throw new LedgerError("صندوق الدولار مطابق، لا يوجد فرق لتسجيله.");
      const size = Math.abs(diff);
      const { rate, value } = dollars({ ...values, usd: String(size) });
      // Missing dollars leave at what they cost, found ones enter at the rate.
      const worth = diff > 0 ? value : dollarCost(context, size);
      const account =
        { sales: SALES, expense: OTHER_EXPENSES }[values.reason] ?? UNVERIFIED;
      return {
        draft: {
          ...common(values),
          kind: "count_usd",
          memo: "مطابقة صندوق الدولار مع العدّ الفعلي",
          lines:
            diff > 0
              ? lines(dr(CASH_USD, worth), cr(account, worth))
              : lines(dr(account, worth), cr(CASH_USD, worth)),
          usd: diff,
          rate,
        },
        plain: [
          `${diff > 0 ? "يزيد" : "ينقص"} صندوق الدولار ${formatDollars(size)} ليصبح ${formatDollars(actual)}.`,
          `تُسجَّل قيمة الفرق في الدفتر ${formatMoney(worth)}. لا يتغير صندوق الليرة.`,
        ],
      };
    },
  },
  {
    id: "count_cash",
    title: "مطابقة صندوق الليرة",
    summary: "عُدّ النقود وصحّح الرقم المسجّل إن اختلف.",
    group: "review",
    steps: [
      {
        title: "كم في الصندوق فعلاً؟",
        fields: [
          money("actual", "المبلغ الموجود بعد العدّ", {
            hint: (context) => `المسجّل الآن: ${formatMoney(context.balances[CASH] ?? 0)}`,
          }),
          choice("reason", "سبب الفرق على الأغلب", [
            ["before", "أمور قديمة قبل هذا النظام"],
            ["sales", "مبيعات لم تُسجَّل"],
            ["expense", "مصاريف لم تُسجَّل"],
          ]),
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const actual = amount(values, "actual", "المبلغ الموجود", true);
      if (!text(values, "actual")) throw new LedgerError("أدخل المبلغ الموجود، ولو كان صفراً.");
      const diff = round2(actual - (context.balances[CASH] ?? 0));
      if (diff === 0) throw new LedgerError("الصندوق مطابق، لا يوجد فرق لتسجيله.");
      const account =
        { sales: SALES, expense: OTHER_EXPENSES }[values.reason] ?? UNVERIFIED;
      const size = Math.abs(diff);
      return simple(
        "count_cash",
        values,
        "مطابقة الصندوق مع العدّ الفعلي",
        diff > 0
          ? lines(dr(CASH, size), cr(account, size))
          : lines(dr(account, size), cr(CASH, size)),
        [
          `${diff > 0 ? "يزيد" : "ينقص"} الصندوق ${formatMoney(size)} ليصبح ${formatMoney(actual)}.`,
        ],
      );
    },
  },
  {
    id: "opening_stock",
    title: "جرد البضاعة الموجودة",
    summary: "سجّل مواد أو أقراصاً كانت عندك قبل النظام.",
    group: "review",
    steps: [
      {
        title: "ماذا يوجد عندك؟",
        fields: [
          choice("what", "النوع", [
            ["product", "منتجات جاهزة"],
            ["raw", "مواد أولية"],
            ["packaging", "مواد تغليف"],
          ]),
          { name: "product", label: "المنتج", type: "product", when: (v) => v.what === "product" },
          { name: "qty", label: "عدد القطع", type: "count", when: (v) => v.what === "product" },
          money("amount", "التكلفة الإجمالية التقديرية", {
            hint: () => "كم كلّفت كلها، وليس ثمن بيعها.",
          }),
          dateField,
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const value = amount(values, "amount", "التكلفة");
      const plain = [
        `يزيد المخزون بقيمة ${formatMoney(value)}، ويُسجَّل المصدر «أرصدة سابقة قيد التدقيق».`,
      ];
      if (values.what === "product") {
        const item = product(context, values);
        const qty = count(values, "qty", "عدد القطع");
        return {
          draft: {
            ...common(values),
            kind: "opening_stock",
            memo: `جرد: ${formatPieces(qty)} – ${item.name}`,
            lines: lines(dr(FINISHED, value), cr(UNVERIFIED, value)),
            product: item.id,
            qty,
          },
          plain,
        };
      }
      const isPackaging = values.what === "packaging";
      return simple(
        "opening_stock",
        values,
        isPackaging ? "جرد مواد التغليف" : "جرد المواد الأولية",
        lines(dr(isPackaging ? PACKAGING : RAW, value), cr(UNVERIFIED, value)),
        plain,
      );
    },
  },
  {
    id: "approve_opening",
    title: "اعتماد الأرصدة السابقة",
    summary: "بعد التأكد منها، تُنقل إلى الفوائض المتراكمة.",
    group: "review",
    steps: [
      {
        title: "تأكيد",
        fields: [
          {
            ...dateField,
            hint: (context) =>
              `المبلغ قيد التدقيق: ${formatMoney(-(context.balances[UNVERIFIED] ?? 0))}`,
          },
          noteField,
        ],
      },
    ],
    build: (context, values) => {
      const value = round2(-(context.balances[UNVERIFIED] ?? 0));
      if (value === 0) throw new LedgerError("لا توجد أرصدة قيد التدقيق.");
      const size = Math.abs(value);
      return simple(
        "approve_opening",
        values,
        "اعتماد الأرصدة السابقة",
        value > 0
          ? lines(dr(UNVERIFIED, size), cr(SURPLUS, size))
          : lines(dr(SURPLUS, size), cr(UNVERIFIED, size)),
        [`ينتقل ${formatMoney(size)} إلى الفوائض المتراكمة. لا يتغير الصندوق.`],
      );
    },
  },
  {
    id: "depreciation",
    title: "إهلاك المعدات",
    summary: "سجّل نقص قيمة المعدات إن لم تحمّله على العيارات.",
    group: "review",
    steps: [
      {
        title: "كم نقصت القيمة؟",
        fields: [
          money("amount", "مبلغ الإهلاك", {
            initial: (context) =>
              String(round2(((context.balances[EQUIPMENT] ?? 0) * context.depreciationRate) / 100)),
            hint: (context) =>
              `المقترح هو ${formatNumber(context.depreciationRate)}٪ من ثمن المعدات عن سنة كاملة.`,
          }),
          dateField,
          noteField,
        ],
      },
    ],
    build: (_context, values) => {
      const value = amount(values, "amount", "المبلغ");
      return simple(
        "depreciation",
        values,
        "إهلاك المعدات",
        lines(dr(DEPRECIATION, value), cr(DEPRECIATION_TOTAL, value)),
        [`تنقص قيمة المعدات ${formatMoney(value)}. لا يتغير الصندوق.`],
      );
    },
  },
  {
    id: "close_year",
    title: "إقفال السنة",
    summary: "ينقل نتيجة السنة إلى الفوائض ويمنع التعديل عليها.",
    group: "review",
    steps: [{ title: "أي سنة؟", fields: [{ name: "year", label: "السنة", type: "year" }] }],
    build: (context, values) => {
      const found = context.years.find((item) => String(item.year) === values.year);
      if (!found) throw new LedgerError("اختر السنة.");
      const entryLines: EntryLine[] = [];
      let surplus = 0;
      for (const [account, value] of Object.entries(found.results)) {
        entryLines.push(value > 0 ? cr(account, value) : dr(account, -value));
        surplus -= value;
      }
      surplus = round2(surplus);
      if (entryLines.length === 0) throw new LedgerError("لا توجد إيرادات أو مصروفات لإقفالها.");
      if (surplus !== 0) {
        entryLines.push(surplus > 0 ? cr(SURPLUS, surplus) : dr(SURPLUS, -surplus));
      }
      return {
        draft: {
          date: `${found.year}-12-31`,
          kind: "close_year",
          memo: `إقفال سنة ${found.year}`,
          lines: entryLines,
        },
        plain: [
          surplus >= 0
            ? `يُضاف فائض السنة ${formatMoney(surplus)} إلى الفوائض المتراكمة.`
            : `يُخصم عجز السنة ${formatMoney(-surplus)} من الفوائض المتراكمة.`,
          `بعدها لا يمكن التسجيل بتاريخ ${found.year} أو قبله.`,
        ],
      };
    },
  },
];

export const KIND_LABELS: Record<EntryKind, string> = {
  ...(Object.fromEntries(OPERATIONS.map((item) => [item.id, item.title])) as Record<
    OperationId,
    string
  >),
  salary: "أجور",
  wage_due: "أجور مستحقة",
  manual: "قيد محاسبي",
  migrated: "دفعة سابقة",
  reversal: "تصحيح",
};

export function buildOperation(
  context: OperationContext,
  id: string,
  values: Values,
): Built {
  const operation = OPERATIONS.find((item) => item.id === id);
  if (!operation) throw new LedgerError("عملية غير معروفة.");
  return operation.build(context, values);
}
